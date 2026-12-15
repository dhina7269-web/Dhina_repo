import { useEffect, useRef } from "react";
import { trpc } from "@/lib/trpc";
import { useUi } from "./ui";

/**
 * Publish and roll back run as background jobs on the server. This hook
 * starts them, polls the newest job while it runs (also after a page reload),
 * and reports how it ended.
 */
export function usePublishJob() {
  const utils = trpc.useUtils();
  const { toast } = useUi();
  const state = trpc.products.publishState.useQuery(undefined, {
    refetchInterval: q => (q.state.data?.status === "running" ? 2000 : false),
  });
  const job = state.data;
  const running = job?.status === "running";

  // Announce the result once, when a job we watched running has finished.
  const watched = useRef<number | null>(null);
  useEffect(() => {
    if (!job) return;
    if (job.status === "running") {
      watched.current = job.id;
      return;
    }
    if (watched.current !== job.id) return;
    watched.current = null;
    if (job.status === "failed") toast(`Publishing failed. The live site was not changed. ${job.error?.split("\n")[0] ?? ""}`, "error");
    else if (job.status === "rollback") toast(`Rolled back — the site now shows the ${job.productCount} products of that version.`);
    else toast(`Published ${job.productCount} products — the site is up to date.`);
    void utils.dashboard.overview.invalidate();
  }, [job, toast, utils]);

  const onStarted = (r: { publishId: number }) => {
    watched.current = r.publishId;
    void utils.products.publishState.invalidate();
    void utils.dashboard.overview.invalidate();
  };
  const onError = (e: { message: string }) => toast(e.message, "error");
  const publish = trpc.products.publish.useMutation({ onSuccess: onStarted, onError });
  const rollback = trpc.products.rollback.useMutation({ onSuccess: onStarted, onError });

  return {
    job,
    running: running || publish.isPending || rollback.isPending,
    publish: () => publish.mutate(),
    rollback: (publishId: number) => rollback.mutate({ publishId }),
  };
}

/** Progress line shown while a job runs. */
export function PublishProgress({ running }: { running: boolean }) {
  if (!running) return null;
  return (
    <div role="status">
      <div className="adm-progress"><span /></div>
      <p className="adm-muted adm-small">
        Rebuilding the site — about a minute. The live site keeps working and switches over when it is ready. You can
        leave this page.
      </p>
    </div>
  );
}
