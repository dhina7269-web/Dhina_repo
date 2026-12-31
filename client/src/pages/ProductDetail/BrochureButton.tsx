import { useState } from "react";
import { ArrowUpRight, Download } from "lucide-react";
import { visitBrochure } from "@/lib/visits";
import { shows } from "@/lib/settings";
import { ownBrochure, type Product } from "@/lib/catalogueCore";

/**
 * The product's brochure. A PDF link set in the admin panel opens as it is;
 * every other product gets one made from its own details.
 */
export function BrochureButton({ product, photo }: { product: Product; photo?: string }) {
  const [state, setState] = useState<"idle" | "busy" | "failed">("idle");
  const link = ownBrochure(product);
  if (!shows("brochure")) return null;
  if (link) {
    return (
      <a className="text-link brochure" href={link} target="_blank" rel="noreferrer" onClick={visitBrochure}>
        View brochure <ArrowUpRight size={15} />
      </a>
    );
  }
  const download = async () => {
    setState("busy");
    visitBrochure();
    try {
      const { downloadBrochure } = await import("@/lib/brochure");
      await downloadBrochure(product, photo);
      setState("idle");
    } catch {
      setState("failed");
    }
  };
  return (
    <>
      <button type="button" className="text-link brochure" onClick={download} disabled={state === "busy"}>
        {state === "busy" ? "Preparing brochure…" : "Download brochure"} <Download size={15} />
      </button>
      {state === "failed" && (
        <p className="small" role="alert">The brochure could not be made. Please check your connection and try again.</p>
      )}
    </>
  );
}
