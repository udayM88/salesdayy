import { useQuery } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
export function VoicemailPlayer({
  path,
  onEnded,
}: {
  path: string;
  onEnded?: () => void;
}): React.JSX.Element {
  const audio = useQuery({
    queryKey: ["voicemail-url", path],
    staleTime: 240_000,
    refetchInterval: 240_000,
    queryFn: async () => {
      const { data, error } = await supabase.storage
        .from("voicemail-library")
        .createSignedUrl(path, 600);
      if (error !== null) {
        throw error;
      }
      return data.signedUrl;
    },
  });
  if (audio.isError) {
    return (
      <p role="alert" className="text-xs text-destructive">
        Couldn't open voicemail audio.
      </p>
    );
  }
  if (audio.data === undefined) {
    return <p className="text-xs text-muted-foreground">Opening audio…</p>;
  }
  return (
    <audio
      aria-label="Voicemail recording"
      controls
      preload="metadata"
      src={audio.data}
      onEnded={onEnded}
      className="w-full"
    />
  );
}
