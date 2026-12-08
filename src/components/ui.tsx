import { useEffect, useState } from "react";
import { Slot } from "@radix-ui/react-slot";
import { clsx } from "clsx";
import { twMerge } from "tailwind-merge";
import {
  MapPin,
  Image as ImageIcon,
  Scan,
  Layers,
  BedDouble,
  Check,
  Clock3,
  X,
  Landmark,
} from "lucide-react";
import { Analog, date, fmt, navigate, statuses, types } from "../model";
export function Button({
  asChild = false,
  className,
  ...p
}: React.ButtonHTMLAttributes<HTMLButtonElement> & { asChild?: boolean }) {
  const Comp = asChild ? Slot : "button";
  return <Comp className={twMerge(clsx("btn", className))} {...p} />;
}
export function Brand() {
  return (
    <span className="brand">
      <i>
        <Landmark size={22} strokeWidth={2} />
      </i>
      <b>
        Fair<span>Value</span>
      </b>
    </span>
  );
}
export function useLoad<T>(fn: () => Promise<T>, deps: unknown[]) {
  const [data, set] = useState<T>();
  const [error, err] = useState("");
  const [iteration, retry] = useState(0);
  useEffect(() => {
    let on = true;
    set(undefined);
    err("");
    fn()
      .then((v) => on && set(v))
      .catch((e) => on && err(e.message));
    return () => {
      on = false;
    };
  }, [...deps, iteration]);
  return { data, error, reload: () => retry((x) => x + 1) };
}
export function State({
  error = "",
  retry,
}: {
  error?: string;
  retry?: () => void;
}) {
  return error ? (
    <div role="alert" className="empty">
      {error} {retry && <Button onClick={retry}>Qayta urinish</Button>}
    </div>
  ) : (
    <div className="skeleton" aria-label="Yuklanmoqda" role="status" />
  );
}
export function Badge({ status }: { status: string }) {
  const I = status === "verified" ? Check : status === "pending" ? Clock3 : X;
  return (
    <span className={"badge " + status}>
      <I size={12} />
      {statuses[status]}
    </span>
  );
}
export function PropertyCard({
  r,
  compact = false,
}: {
  r: Analog;
  compact?: boolean;
}) {
  return (
    <article
      className="property"
      tabIndex={0}
      role="link"
      onClick={() => navigate(r.id)}
      onKeyDown={(e) => e.key === "Enter" && navigate(r.id)}
    >
      <div className="photo">
        {r.main_photo_url ? (
          <img src={r.main_photo_url} alt={r.title} />
        ) : (
          <ImageIcon />
        )}
        <span className="photoType">{types[r.property_type]}</span>
        <span className="photoCount">
          <ImageIcon size={12} />
          {r.photos.length}
        </span>
      </div>
      <div className="cardbody">
        <div className="caption">
          <span>FV-{String(r.number).padStart(4, "0")}</span>
          <Badge status={r.status} />
        </div>
        <h3>{r.title}</h3>
        <p className="muted addr">
          <MapPin size={14} />
          {compact ? r.district + " tumani, " + r.city : r.address}
        </p>
        <div className="specs">
          <span>
            <Scan />
            {r.area} m²
          </span>
          {r.rooms != null && (
            <span>
              <BedDouble />
              {r.rooms} xona
            </span>
          )}
          {r.floor != null && (
            <span>
              <Layers />
              {r.floor}-qavat
            </span>
          )}
        </div>
        <div className="cost">
          <strong>
            {fmt(r.price)} <small>{r.currency}</small>
          </strong>
          <span>{fmt(r.price_m2)} / m²</span>
        </div>
        {!compact && (
          <small>
            {r.condition} · {date(r.listing_date)} {r.demo && "· Demo"}
          </small>
        )}
      </div>
    </article>
  );
}
export function Heading({
  title,
  sub,
  action,
}: {
  title: string;
  sub?: string;
  action?: React.ReactNode;
}) {
  return (
    <div className="pageHeading">
      <div>
        <h1>{title}</h1>
        {sub && <p>{sub}</p>}
      </div>
      {action}
    </div>
  );
}
