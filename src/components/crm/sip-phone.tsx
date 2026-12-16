import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import type { JSX, ReactNode } from "react";
import { Cable, LoaderCircle } from "lucide-react";
import { z } from "zod";
import { Inviter, Registerer, RegistererState, SessionState, UserAgent, Web } from "sip.js";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  emptySipAccount,
  loadSipSettings,
  saveSipSettings,
  sipAccountSchema,
  sipTarget,
} from "@/lib/sip";
import type { SipAccount, SipSettings, SipStatus } from "@/lib/sip";

export type SipCall = {
  mute: (muted: boolean) => void;
  hold: (held: boolean) => Promise<void>;
  sendDtmf: (tone: string) => boolean;
  end: () => Promise<void>;
};

type SipCallEvents = {
  onEstablished: () => void;
  onMedia: (local: MediaStream, remote: MediaStream) => void;
  onTerminated: () => void;
  onError: (message: string) => void;
};

type SipPhoneApi = {
  status: SipStatus;
  error: string | null;
  settings: SipSettings | null;
  connect: (account: SipAccount) => Promise<void>;
  disconnect: () => Promise<void>;
  dial: (phone: string, events: SipCallEvents) => Promise<SipCall>;
};

const SipPhoneContext = createContext<SipPhoneApi | null>(null);
const errorSchema = z.instanceof(Error);
const webHandlerSchema = z.instanceof(Web.SessionDescriptionHandler);

export function useSipPhone(): SipPhoneApi {
  const value = useContext(SipPhoneContext);
  if (value === null) {
    throw new Error("useSipPhone must be used inside SipProvider");
  }
  return value;
}

function errorMessage(error: Error | undefined, fallback: string): string {
  return error !== undefined && error.message !== "" ? error.message : fallback;
}

export function SipProvider({
  userId,
  children,
}: {
  userId: string;
  children: ReactNode;
}): JSX.Element {
  const [status, setStatus] = useState<SipStatus>("disconnected");
  const [error, setError] = useState<string | null>(null);
  const [settings, setSettings] = useState<SipSettings | null>(null);
  const userAgentRef = useRef<UserAgent | null>(null);
  const registererRef = useRef<Registerer | null>(null);
  const activeSessionRef = useRef<Inviter | null>(null);
  const remoteAudioRef = useRef<HTMLAudioElement | null>(null);

  useEffect(() => {
    setSettings(loadSipSettings(userId));
  }, [userId]);

  const closeAgent = useCallback(async (): Promise<void> => {
    const agent = userAgentRef.current;
    const registerer = registererRef.current;
    userAgentRef.current = null;
    registererRef.current = null;
    const closing: Array<Promise<unknown>> = [];
    if (registerer !== null) {
      closing.push(registerer.dispose());
    }
    if (agent !== null) {
      closing.push(agent.stop());
    }
    await Promise.allSettled(closing);
  }, []);

  useEffect(() => {
    return () => {
      void closeAgent();
    };
  }, [closeAgent]);

  const connect = useCallback(
    async (account: SipAccount): Promise<void> => {
      if (activeSessionRef.current !== null) {
        throw new Error("End the active call before changing the PBX connection.");
      }
      const parsed = sipAccountSchema.safeParse(account);
      if (!parsed.success) {
        throw new Error(parsed.error.issues[0]?.message ?? "Check the SIP account details.");
      }
      await closeAgent();
      setStatus("connecting");
      setError(null);
      saveSipSettings(userId, parsed.data);
      setSettings({
        server: parsed.data.server,
        domain: parsed.data.domain,
        username: parsed.data.username,
        authUsername: parsed.data.authUsername,
        displayName: parsed.data.displayName,
      });
      const uri = UserAgent.makeURI(`sip:${parsed.data.username}@${parsed.data.domain}`);
      if (uri === undefined) {
        setStatus("failed");
        throw new Error("The SIP username or domain is not valid.");
      }
      const agent = new UserAgent({
        uri,
        authorizationUsername:
          parsed.data.authUsername === "" ? parsed.data.username : parsed.data.authUsername,
        authorizationPassword: parsed.data.password,
        displayName: parsed.data.displayName,
        transportOptions: { server: parsed.data.server, traceSip: false },
        logBuiltinEnabled: false,
        logConfiguration: false,
        gracefulShutdown: false,
        delegate: {
          onDisconnect: (disconnectError) => {
            if (userAgentRef.current !== agent) {
              return;
            }
            setStatus("failed");
            setError(
              disconnectError === undefined
                ? "The PBX connection closed. Reconnect before making another live call."
                : errorMessage(disconnectError, "The PBX connection closed."),
            );
          },
        },
      });
      const registerer = new Registerer(agent);
      userAgentRef.current = agent;
      registererRef.current = registerer;
      registerer.stateChange.addListener((state) => {
        if (registererRef.current !== registerer) {
          return;
        }
        if (state === RegistererState.Registered) {
          setStatus("registered");
          setError(null);
        } else if (state === RegistererState.Unregistered) {
          setStatus("failed");
          setError("The PBX registration ended. Reconnect before making another live call.");
        }
      });
      try {
        await agent.start();
        await registerer.register();
      } catch (connectError) {
        userAgentRef.current = null;
        registererRef.current = null;
        await Promise.allSettled([registerer.dispose(), agent.stop()]);
        const message = errorMessage(
          errorSchema.safeParse(connectError).data,
          "Couldn't register. Check the WSS address, SIP domain, extension and password.",
        );
        setStatus("failed");
        setError(message);
        throw new Error(message, { cause: connectError });
      }
    },
    [closeAgent, userId],
  );

  const disconnect = useCallback(async (): Promise<void> => {
    if (activeSessionRef.current !== null) {
      throw new Error("End the active call before disconnecting the PBX.");
    }
    await closeAgent();
    setStatus("disconnected");
    setError(null);
  }, [closeAgent]);

  const dial = useCallback(
    async (phone: string, events: SipCallEvents): Promise<SipCall> => {
      const agent = userAgentRef.current;
      if (status !== "registered" || agent === null) {
        throw new Error("Connect and register the PBX account before making a live call.");
      }
      if (activeSessionRef.current !== null) {
        throw new Error("Finish the active PBX call before dialing again.");
      }
      const targetString = sipTarget(phone, settings?.domain ?? "");
      const target = targetString === null ? undefined : UserAgent.makeURI(targetString);
      if (target === undefined) {
        throw new Error("Enter a valid phone number using digits, +, * or #.");
      }
      const inviter = new Inviter(agent, target, {
        sessionDescriptionHandlerOptions: { constraints: { audio: true, video: false } },
      });
      activeSessionRef.current = inviter;

      const clearRemoteAudio = (): void => {
        const audio = remoteAudioRef.current;
        if (audio !== null) {
          audio.pause();
          audio.srcObject = null;
        }
      };
      const playRemoteAudio = async (): Promise<void> => {
        const handler = webHandlerSchema.safeParse(inviter.sessionDescriptionHandler);
        const audio = remoteAudioRef.current;
        if (!handler.success || audio === null) {
          events.onError("This browser couldn't attach the PBX audio stream.");
          return;
        }
        audio.srcObject = handler.data.remoteMediaStream;
        events.onMedia(handler.data.localMediaStream, handler.data.remoteMediaStream);
        try {
          await audio.play();
        } catch {
          events.onError("The browser blocked call audio. Allow audio for this site and redial.");
        }
      };

      inviter.stateChange.addListener((state) => {
        if (state === SessionState.Established) {
          void playRemoteAudio();
          events.onEstablished();
        } else if (state === SessionState.Terminated) {
          if (activeSessionRef.current === inviter) {
            activeSessionRef.current = null;
          }
          clearRemoteAudio();
          events.onTerminated();
        }
      });

      try {
        await inviter.invite();
      } catch (dialError) {
        if (activeSessionRef.current === inviter) {
          activeSessionRef.current = null;
        }
        clearRemoteAudio();
        throw new Error(
          errorMessage(errorSchema.safeParse(dialError).data, "The PBX couldn't start this call."),
          { cause: dialError },
        );
      }

      return {
        mute: (muted) => {
          const handler = webHandlerSchema.safeParse(inviter.sessionDescriptionHandler);
          if (handler.success) {
            handler.data.enableSenderTracks(!muted);
          }
        },
        hold: async (held) => {
          await inviter.invite({
            sessionDescriptionHandlerModifiers: held ? [Web.holdModifier] : [],
          });
        },
        sendDtmf: (tone) => inviter.sessionDescriptionHandler?.sendDtmf(tone) ?? false,
        end: async () => {
          if (
            inviter.state === SessionState.Initial ||
            inviter.state === SessionState.Establishing
          ) {
            await inviter.cancel();
          } else if (inviter.state === SessionState.Established) {
            await inviter.bye();
          }
        },
      };
    },
    [settings?.domain, status],
  );

  const value = useMemo<SipPhoneApi>(
    () => ({ status, error, settings, connect, disconnect, dial }),
    [status, error, settings, connect, disconnect, dial],
  );

  return (
    <SipPhoneContext.Provider value={value}>
      {children}
      <audio ref={remoteAudioRef} autoPlay playsInline className="hidden" aria-hidden="true" />
    </SipPhoneContext.Provider>
  );
}

export function SipConnectionDialog({ onClose }: { onClose: () => void }): JSX.Element {
  const sip = useSipPhone();
  const [account, setAccount] = useState<SipAccount>({
    ...emptySipAccount,
    ...sip.settings,
    password: "",
  });
  const [formError, setFormError] = useState<string | null>(null);
  const busy = sip.status === "connecting";

  const update = (key: keyof SipAccount, value: string): void => {
    setAccount((current) => ({ ...current, [key]: value }));
    setFormError(null);
  };
  const submit = async (): Promise<void> => {
    const parsed = sipAccountSchema.safeParse(account);
    if (!parsed.success) {
      setFormError(parsed.error.issues[0]?.message ?? "Check the SIP account details.");
      return;
    }
    setFormError(null);
    try {
      await sip.connect(parsed.data);
      onClose();
    } catch (connectError) {
      setFormError(
        errorMessage(errorSchema.safeParse(connectError).data, "Couldn't connect to the PBX."),
      );
    }
  };
  const disconnect = async (): Promise<void> => {
    try {
      await sip.disconnect();
      setFormError(null);
    } catch (disconnectError) {
      setFormError(
        errorMessage(errorSchema.safeParse(disconnectError).data, "Couldn't disconnect the PBX."),
      );
    }
  };
  return (
    <Dialog
      open
      onOpenChange={(open) => {
        if (!open && !busy) {
          onClose();
        }
      }}
    >
      <DialogContent className="max-h-[90dvh] overflow-y-auto sm:max-w-md">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <Cable className="size-5" /> Connect a PBX / VoIP account
          </DialogTitle>
          <DialogDescription>
            Use any provider that supports SIP over secure WebSocket (WSS) and WebRTC.
          </DialogDescription>
        </DialogHeader>
        <details className="rounded-md border bg-muted/40 px-3 py-2 text-xs">
          <summary className="cursor-pointer font-medium">
            Using 3CX? Check compatibility first
          </summary>
          <div className="mt-2 space-y-1.5 text-muted-foreground">
            <p>
              3CX does not generally support direct third-party WebRTC registration. Connect a
              WebRTC-to-SIP gateway to your 3CX trunk or extension, then enter the gateway's details
              below.
            </p>
            <ul className="list-disc space-y-1 pl-4">
              <li>The gateway provides a WSS URL, SIP domain and extension credentials.</li>
              <li>Its TLS certificate must be trusted by your browser.</li>
              <li>WebRTC media (DTLS-SRTP) and microphone access must be allowed.</li>
              <li>
                Do not use your 3CX web-client password unless the gateway administrator confirms
                it.
              </li>
            </ul>
          </div>
        </details>
        <form
          className="space-y-3"
          onSubmit={(event) => {
            event.preventDefault();
            void submit();
          }}
        >
          <SipField
            id="sip-server"
            label="Secure WebSocket URL"
            value={account.server}
            placeholder="wss://pbx.example.com:7443"
            onChange={(value) => {
              update("server", value);
            }}
          />
          <SipField
            id="sip-domain"
            label="SIP domain"
            value={account.domain}
            placeholder="pbx.example.com"
            onChange={(value) => {
              update("domain", value);
            }}
          />
          <div className="grid gap-3 sm:grid-cols-2">
            <SipField
              id="sip-username"
              label="Extension / SIP username"
              value={account.username}
              placeholder="1001"
              onChange={(value) => {
                update("username", value);
              }}
            />
            <SipField
              id="sip-auth"
              label="Auth ID (if different)"
              value={account.authUsername}
              placeholder="Usually the same"
              onChange={(value) => {
                update("authUsername", value);
              }}
            />
          </div>
          <SipField
            id="sip-password"
            label="SIP password"
            value={account.password}
            type="password"
            autoComplete="current-password"
            onChange={(value) => {
              update("password", value);
            }}
          />
          <SipField
            id="sip-display"
            label="Caller display name (optional)"
            value={account.displayName}
            placeholder="Alex Morgan"
            onChange={(value) => {
              update("displayName", value);
            }}
          />
          <p className="rounded-md bg-muted px-3 py-2 text-xs text-muted-foreground">
            Your password is used only in this browser session and is never saved. UDP/TCP-only SIP
            accounts need a WebRTC gateway such as Asterisk, FreeSWITCH or Kamailio.
          </p>
          {formError !== null || sip.error !== null ? (
            <p
              role="alert"
              className="rounded-md bg-destructive/10 px-3 py-2 text-xs text-destructive"
            >
              {formError ?? sip.error}
            </p>
          ) : null}
          <div className="flex flex-col-reverse gap-2 sm:flex-row sm:justify-between">
            {sip.status === "disconnected" ? (
              <span />
            ) : (
              <Button
                type="button"
                variant="ghost"
                disabled={busy}
                onClick={() => void disconnect()}
              >
                Use simulated line
              </Button>
            )}
            <Button type="submit" disabled={busy}>
              {busy ? (
                <LoaderCircle className="size-4 animate-spin" />
              ) : (
                <Cable className="size-4" />
              )}
              {busy ? "Registering…" : "Connect & register"}
            </Button>
          </div>
        </form>
      </DialogContent>
    </Dialog>
  );
}

function SipField({
  id,
  label,
  value,
  onChange,
  placeholder,
  type = "text",
  autoComplete,
}: {
  id: string;
  label: string;
  value: string;
  onChange: (value: string) => void;
  placeholder?: string;
  type?: string;
  autoComplete?: string;
}): JSX.Element {
  return (
    <div className="space-y-1.5">
      <Label htmlFor={id}>{label}</Label>
      <Input
        id={id}
        value={value}
        type={type}
        placeholder={placeholder}
        autoComplete={autoComplete}
        onChange={(event) => {
          onChange(event.target.value);
        }}
      />
    </div>
  );
}
