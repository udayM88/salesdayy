import { useState } from "react";
import { Link } from "@tanstack/react-router";
import { useVoicemails } from "@/hooks/use-calling-tools";
import { Button } from "@/components/ui/button";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { VoicemailPlayer } from "@/components/crm/voicemail-player";
export function VoicemailAssist({
  disabled,
  onWrap,
}: {
  disabled: boolean;
  onWrap: () => void;
}): React.JSX.Element {
  const messages = useVoicemails();
  const [selected, setSelected] = useState("");
  const [played, setPlayed] = useState(false);
  const message = messages.data?.find((item) => item.id === selected);
  return (
    <div className="space-y-3 border-t pt-3">
      <h3 className="text-sm font-semibold">Voicemail preview</h3>
      <p className="text-xs text-muted-foreground">
        Simulated line · audio plays only in your browser, not to the prospect.
      </p>
      {messages.isError ? (
        <p role="alert" className="text-xs text-destructive">
          Couldn't load voicemail recordings.
        </p>
      ) : messages.isPending ? (
        <p className="text-xs">Loading messages…</p>
      ) : (messages.data ?? []).length === 0 ? (
        <Link to="/playbooks" className="text-sm text-primary underline">
          Add a voicemail recording
        </Link>
      ) : (
        <>
          <Select
            value={selected}
            onValueChange={(value) => {
              setSelected(value);
              setPlayed(false);
            }}
            disabled={disabled}
          >
            <SelectTrigger aria-label="Choose voicemail message">
              <SelectValue placeholder="Choose voicemail message" />
            </SelectTrigger>
            <SelectContent>
              {(messages.data ?? []).map((item) => (
                <SelectItem key={item.id} value={item.id}>
                  {item.title}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
          {message === undefined ? null : (
            <>
              <VoicemailPlayer
                key={message.id}
                path={message.recording_path}
                onEnded={() => {
                  setPlayed(true);
                }}
              />
              {message.script === "" ? null : (
                <p className="text-xs text-muted-foreground">{message.script}</p>
              )}
              <Button
                variant="outline"
                className="w-full"
                disabled={disabled || !played}
                onClick={onWrap}
              >
                Finish preview & wrap up
              </Button>
            </>
          )}
        </>
      )}
    </div>
  );
}
