import { Link, useSearch } from "wouter";
import { Monitor, Smartphone } from "lucide-react";
import type { Device } from "@shared/homeContent";

export const DEVICE_NAME: Record<Device, string> = { desktop: "Desktop", mobile: "Mobile" };

/** The version being edited is in the address (?view=mobile), so a reload or a shared link keeps it. */
export function useEditDevice(): Device {
  return new URLSearchParams(useSearch()).get("view") === "mobile" ? "mobile" : "desktop";
}
export const withDevice = (href: string, device: Device) => (device === "mobile" ? `${href}?view=mobile` : href);

/** Desktop / Mobile switch. Links, so unsaved work is asked about first (useLeaveGuard). */
export function DeviceSwitch({ href }: { href: string }) {
  const device = useEditDevice();
  const option = (d: Device, Icon: typeof Monitor, hint: string) => (
    <Link href={withDevice(href, d)} className={device === d ? "on" : ""} aria-current={device === d ? "true" : undefined}>
      <Icon size={20} aria-hidden="true" />
      <span>
        <b>{DEVICE_NAME[d]}</b>
        <small>{hint}</small>
      </span>
    </Link>
  );
  return (
    <div className={`adm-device is-${device}`}>
      <nav className="adm-device-switch" aria-label="Version to edit">
        {option("desktop", Monitor, "Computers and tablets")}
        {option("mobile", Smartphone, "Phones")}
      </nav>
      <p>
        You are editing the <b>{DEVICE_NAME[device]} version</b>. Changes here never change the {device === "desktop" ? "Mobile" : "Desktop"} version.
      </p>
    </div>
  );
}
