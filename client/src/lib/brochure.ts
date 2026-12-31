import { FALLBACK_SITE_ORIGIN } from "@shared/siteOrigin";
import { brand, imgSrc, price, sku, type Product } from "./catalogueCore";
import { mainAddress, siteSettings } from "./settings";
import { brochurePdf, type Jpeg } from "./brochurePdf";

/** A picture of this site as a JPEG on white; undefined when it cannot be read. */
async function jpeg(src: string, max: number): Promise<Jpeg | undefined> {
  try {
    const img = new Image();
    img.src = src;
    await img.decode();
    const k = Math.min(1, max / Math.max(img.naturalWidth, img.naturalHeight));
    const canvas = document.createElement("canvas");
    canvas.width = Math.max(1, Math.round(img.naturalWidth * k));
    canvas.height = Math.max(1, Math.round(img.naturalHeight * k));
    const ctx = canvas.getContext("2d");
    if (!ctx) return undefined;
    ctx.fillStyle = "#fff";
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
    const blob = await new Promise<Blob | null>(done => canvas.toBlob(done, "image/jpeg", 0.88));
    if (!blob) return undefined;
    return { bytes: new Uint8Array(await blob.arrayBuffer()), width: canvas.width, height: canvas.height };
  } catch {
    return undefined;
  }
}

/** Makes the product's brochure in the browser and saves it as a PDF. */
export async function downloadBrochure(product: Product, photo?: string) {
  const [logo, picture] = await Promise.all([
    jpeg("/images/oprl-logo-v3.png", 445),
    photo ? jpeg(imgSrc(photo), 900) : undefined,
  ]);
  const file = brochurePdf({
    name: product.name,
    category: product.category,
    brand: brand(product),
    code: sku(product),
    price: price(product),
    description: product.description ?? [],
    specs: product.specs ?? [],
    extraTables: product.extraTables ?? [],
    additional: product.additional ?? [],
    company: {
      name: "Oprl Biosciences Pvt. Ltd.",
      address: mainAddress,
      phone: siteSettings.phone,
      email: siteSettings.email,
      website: new URL(FALLBACK_SITE_ORIGIN).host,
    },
    logo,
    photo: picture,
  });
  const url = URL.createObjectURL(new Blob([file as BlobPart], { type: "application/pdf" }));
  const a = document.createElement("a");
  a.href = url;
  a.download = `oprl-${product.slug}.pdf`;
  document.body.append(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 60_000);
}
