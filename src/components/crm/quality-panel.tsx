import { useEffect, useState } from 'react';
import type { JSX } from 'react';
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Star } from "lucide-react";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import { useMe } from "@/hooks/use-auth";
import { qualityDecisionError } from "@/lib/research";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { cn } from "@/lib/utils";

export function QualityPanel({ callId }: { callId: string }): JSX.Element {
  const { me } = useMe();
  const qc = useQueryClient();
  const admin = me?.role === "admin";
  const [rating, setRating] = useState(0);
  const [feedback, setFeedback] = useState("");
  const [error, setError] = useState<string | null>(null);
  const review = useQuery({
    queryKey: ["quality-review", callId],
    queryFn: async () => {
      const { data, error: readError } = await supabase
        .from("lead_quality_reviews")
        .select("*")
        .eq("call_id", callId)
        .maybeSingle();
      if (readError !== null) {
        throw readError;
      }
      return data;
    },
  });
  useEffect(() => {
    setRating(review.data?.human_rating ?? 0);
    setFeedback(review.data?.feedback ?? "");
  }, [review.data]);
  const save = useMutation({
    mutationFn: async (status: string | null) => {
      if (review.data === null || review.data === undefined) {
        throw new Error("No converted-lead submission exists for this call.");
      }
      if (rating < 1 || rating > 5) {
        throw new Error("Choose a human rating from 1 to 5 stars.");
      }
      if (status !== null) {
        const decisionError = qualityDecisionError(review.data.status, status, feedback);
        if (decisionError !== null) {
          throw new Error(decisionError);
        }
      }
      const values =
        status === null
          ? { human_rating: rating, feedback }
          : { human_rating: rating, feedback, status };
      const { error: updateError } = await supabase
        .from("lead_quality_reviews")
        .update(values)
        .eq("id", review.data.id);
      if (updateError !== null) {
        throw updateError;
      }
    },
    onSuccess: async (_data, status) => {
      toast.success(status === null ? "Human rating saved." : "Quality decision saved.");
      setError(null);
      await Promise.all([
        qc.invalidateQueries({ queryKey: ["quality-review", callId] }),
        qc.invalidateQueries({ queryKey: ["quality-reviews"] }),
        qc.invalidateQueries({ queryKey: ["lead-quality"] }),
        qc.invalidateQueries({ queryKey: ["dashboard-snapshot"] }),
      ]);
    },
    onError: (saveError) =>{ 
      setError(
        saveError instanceof Error ? saveError.message : "The quality review could not be saved.",
      ); },
  });
  if (review.isPending) {
    return <p className="text-sm text-muted-foreground">Loading lead quality…</p>;
  }
  if (review.isError) {
    return (
      <div>
        <p role="alert" className="text-sm text-destructive">
          Lead quality could not load.
        </p>
        <Button size="sm" variant="outline" onClick={() => void review.refetch()}>
          Retry quality
        </Button>
      </div>
    );
  }
  if (review.data === null || review.data === undefined) {
    return (
      <p className="rounded-md border border-dashed p-3 text-sm text-muted-foreground">
        This call did not create a converted-lead quality submission.
      </p>
    );
  }
  const status = review.data.status;
  return (
    <div className="space-y-3 rounded-lg border bg-muted/20 p-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h3 className="font-medium">Lead quality & human rating</h3>
          <p className="text-xs text-muted-foreground">Separate from the AI’s 0–100 call score.</p>
        </div>
        <span className="rounded bg-secondary px-2 py-1 text-xs capitalize">
          {status}
          {status === "delivered" && review.data.delivery_route !== null
            ? ` · ${review.data.delivery_route}`
            : ""}
        </span>
      </div>
      <div className="flex items-center gap-1" aria-label="Human quality rating">
        {[1, 2, 3, 4, 5].map((value) => (
          <Button
            key={value}
            type="button"
            size="sm"
            variant="ghost"
            disabled={!admin || save.isPending}
            aria-label={`${value} star${value === 1 ? "" : "s"}`}
            aria-pressed={rating === value}
            onClick={() =>{  setRating(value); }}
          >
            <Star
              className={cn(
                "size-5",
                value <= rating ? "fill-primary text-primary" : "text-muted-foreground",
              )}
            />
          </Button>
        ))}
        <span className="ml-2 text-sm">{rating === 0 ? "Not rated" : `${rating} / 5`}</span>
      </div>
      {admin ? (
        <>
          <Textarea
            aria-label="Human quality feedback"
            value={feedback}
            maxLength={2000}
            placeholder="Quality feedback, missing checks or disqualification reason"
            onChange={(event) =>{  setFeedback(event.target.value); }}
          />
          {error === null ? null : (
            <p role="alert" className="text-sm text-destructive">
              {error}
            </p>
          )}
          <div className="flex flex-wrap gap-2">
            <Button
              size="sm"
              variant="outline"
              disabled={save.isPending || rating === 0}
              onClick={() =>{  save.mutate(null); }}
            >
              Save human rating
            </Button>
            {status === "pending" || status === "returned" ? (
              <>
                <Button size="sm" disabled={save.isPending} onClick={() =>{  save.mutate("approved"); }}>
                  Approve
                </Button>
                <Button
                  size="sm"
                  variant="outline"
                  disabled={save.isPending}
                  onClick={() =>{  save.mutate("qualified"); }}
                >
                  Qualified for campaign
                </Button>
                <Button
                  size="sm"
                  variant="destructive"
                  disabled={save.isPending}
                  onClick={() =>{  save.mutate("disqualified"); }}
                >
                  Disqualify
                </Button>
                <Button
                  size="sm"
                  variant="ghost"
                  disabled={save.isPending}
                  onClick={() =>{  save.mutate("returned"); }}
                >
                  Return with feedback
                </Button>
              </>
            ) : null}
            {status === "approved" || status === "qualified" ? (
              <Button size="sm" disabled={save.isPending} onClick={() =>{  save.mutate("delivered"); }}>
                Mark delivered
              </Button>
            ) : null}
          </div>
        </>
      ) : (
        <p className="text-sm text-muted-foreground">
          Admin feedback: {feedback === "" ? "Awaiting human review" : feedback}
        </p>
      )}
    </div>
  );
}
