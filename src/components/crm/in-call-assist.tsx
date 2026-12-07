import { useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { Sparkles, LoaderCircle } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { useBattlecards } from "@/hooks/use-calling-tools";
import { coachCall } from "@/lib/calling-tools.functions";
import { coachingSchema } from "@/lib/calling-tools";
import type { Coaching } from "@/lib/calling-tools";

export function InCallAssist({ callId }: { callId: string }): React.JSX.Element {
  const [remark, setRemark] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [result, setResult] = useState<Coaching | null>(null);
  const [cardId, setCardId] = useState("");
  const cards = useBattlecards();
  const card = cards.data?.find((item) => item.id === cardId);
  const coach = useServerFn(coachCall);
  const qc = useQueryClient();
  const history = useQuery({
    queryKey: ["call-coaching", callId],
    queryFn: async () => {
      const { data, error: readError } = await supabase
        .from("call_coaching")
        .select("*")
        .eq("call_id", callId)
        .order("created_at", { ascending: false });
      if (readError !== null) {
        throw readError;
      }
      return data;
    },
  });
  const request = async (): Promise<void> => {
    setBusy(true);
    setError(null);
    setResult(null);
    try {
      const response = await coach({ data: { callId, utterance: remark } });
      setResult(response.coaching);
      setError(response.error);
      await qc.invalidateQueries({ queryKey: ["call-coaching", callId] });
    } catch {
      setError("Couldn't confirm the coaching result. Check history before requesting again.");
    } finally {
      setBusy(false);
    }
  };
  return (
    <div className="border-t pt-4">
      <h3 className="mb-2 text-sm font-semibold">Objection assistant</h3>
      <Tabs defaultValue="playbook">
        <TabsList className="w-full">
          <TabsTrigger value="playbook">Battlecards</TabsTrigger>
          <TabsTrigger value="ai">AI coach</TabsTrigger>
          <TabsTrigger value="history">History</TabsTrigger>
        </TabsList>
        <TabsContent value="playbook">
          {cards.isError ? (
            <p role="alert" className="text-xs text-destructive">
              Couldn't load battlecards.
            </p>
          ) : cards.isPending ? (
            <p className="text-xs">Loading playbook…</p>
          ) : (
            <>
              <Select value={cardId} onValueChange={setCardId}>
                <SelectTrigger aria-label="Choose objection">
                  <SelectValue placeholder="Choose objection" />
                </SelectTrigger>
                <SelectContent>
                  {(cards.data ?? [])
                    .filter((item) => item.active)
                    .map((item) => (
                      <SelectItem key={item.id} value={item.id}>
                        {item.title}
                      </SelectItem>
                    ))}
                </SelectContent>
              </Select>
              {card === undefined ? (
                <p className="mt-2 text-xs text-muted-foreground">
                  {(cards.data ?? []).length === 0
                    ? "No battlecards published."
                    : "No objection selected."}
                </p>
              ) : (
                <div className="mt-3 space-y-2 text-sm">
                  <p className="italic text-muted-foreground">“{card.objection}”</p>
                  <p>{card.response}</p>
                  {card.question === "" ? null : <p className="font-medium">{card.question}</p>}
                </div>
              )}
            </>
          )}
        </TabsContent>
        <TabsContent value="ai">
          <div className="space-y-2">
            <Label htmlFor="prospect-remark">Prospect's remark</Label>
            <Textarea
              id="prospect-remark"
              value={remark}
              maxLength={1000}
              rows={2}
              onChange={(event) => {
                setRemark(event.target.value);
              }}
              placeholder="What did the prospect say?"
            />
            <p className="text-[11px] text-muted-foreground">
              Agent-entered context · automatic listening not connected
            </p>
            <Button
              className="w-full"
              size="sm"
              disabled={busy || remark.trim().length < 3}
              onClick={() => {
                void request();
              }}
            >
              {busy ? (
                <LoaderCircle className="size-4 animate-spin" />
              ) : (
                <Sparkles className="size-4" />
              )}
              {busy ? "Preparing response…" : "Get coaching"}
            </Button>
            {error === null ? null : (
              <p role="alert" className="text-xs text-destructive">
                {error}
              </p>
            )}
            {result === null ? null : <CoachingAdvice coaching={result} />}
          </div>
        </TabsContent>
        <TabsContent value="history">
          {history.isError ? (
            <p role="alert" className="text-xs text-destructive">
              Couldn't load coaching history.
            </p>
          ) : (history.data ?? []).length === 0 ? (
            <p className="text-xs text-muted-foreground">No coaching requests for this call.</p>
          ) : (
            <div className="space-y-3">
              {(history.data ?? []).map((item) => {
                const parsed = coachingSchema.safeParse(item.response);
                return (
                  <div key={item.id} className="border-b pb-3">
                    <p className="mb-2 text-xs italic text-muted-foreground">“{item.utterance}”</p>
                    {parsed.success ? <CoachingAdvice coaching={parsed.data} /> : null}
                  </div>
                );
              })}
            </div>
          )}
        </TabsContent>
      </Tabs>
    </div>
  );
}
function CoachingAdvice({ coaching }: { coaching: Coaching }): React.JSX.Element {
  return (
    <div className="space-y-2 text-sm">
      <p className={coaching.stop_pitch ? "font-semibold text-destructive" : "font-semibold"}>
        {coaching.heading}
      </p>
      <p className="text-muted-foreground">{coaching.acknowledgement}</p>
      <p>{coaching.response}</p>
      {coaching.question === "" ? null : <p className="font-medium">{coaching.question}</p>}
      {coaching.caution === "" ? null : (
        <p className="text-xs text-warning-foreground">{coaching.caution}</p>
      )}
    </div>
  );
}
