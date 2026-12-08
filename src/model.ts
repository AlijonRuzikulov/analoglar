export type Photo = { url: string; description: string };
export type Analog = {
  id: string;
  number: number;
  owner_id: string;
  title: string;
  property_type: string;
  transaction_type: string;
  address: string;
  region: string;
  region_id: string;
  city: string;
  city_id: string;
  district: string;
  district_id: string;
  neighborhood: string;
  street: string;
  house: string;
  latitude: number;
  longitude: number;
  price: number;
  currency: string;
  price_m2: number;
  area: number;
  rooms: number | null;
  floor: number | null;
  condition: string;
  source_url: string | null;
  listing_date: string;
  extra: Record<string, any>;
  details: Record<string, any>;
  photos: Photo[];
  main_photo_url: string | null;
  status: string;
  demo: boolean;
  archived: boolean;
  version: number;
  created_at: string;
  updated_at: string;
  contact?: string;
  price_history?: { price: number; currency: string; at: string }[];
  duplicates?: { id: string; title: string }[];
  distance_m?: number;
  similarity?: number;
  reasons?: string[];
};
export type Place = {
  id: string;
  name: string;
  region_id?: string;
  district_id?: string | null;
};
export type Locations = {
  regions: Place[];
  cities: Place[];
  districts: Place[];
  neighborhoods: Place[];
};
export type User = { id: string; role: string; email: string };
export type Config = {
  demo: boolean;
  url: string;
  anonKey: string;
  photoLimit: number;
  maxBytes: number;
  adapter: string;
};
export const types: Record<string, string> = {
  apartment: "Kvartira",
  house: "Hovli uy",
  commercial: "Tijorat binosi",
  land: "Yer uchastkasi",
};
export const statuses: Record<string, string> = {
  verified: "Tasdiqlangan",
  pending: "Tekshiruvda",
  rejected: "Rad etilgan",
};
export const fmt = (n: number) =>
  new Intl.NumberFormat("uz-Latn", { maximumFractionDigits: 0 }).format(n);
export const monthNames = [
  "yanvar",
  "fevral",
  "mart",
  "aprel",
  "may",
  "iyun",
  "iyul",
  "avgust",
  "sentabr",
  "oktabr",
  "noyabr",
  "dekabr",
];
export const date = (v: string) => {
  const d = new Date(v);
  return d.getDate() + " " + monthNames[d.getMonth()] + " " + d.getFullYear();
};
export const ageDays = (v: string) =>
  Math.max(0, Math.floor((Date.now() - new Date(v).getTime()) / 86400000));
export const go = (route: string) => {
  location.hash = route;
};
export function navigate(id: string) {
  go("detail/" + id);
}
let token = "";
export function setToken(v: string) {
  token = v;
}
export async function api<T = any>(
  url: string,
  method = "GET",
  body?: unknown,
): Promise<T> {
  const res = await fetch("/api/v1" + url, {
    method,
    headers: {
      ...(token ? { Authorization: "Bearer " + token } : {}),
      ...(body ? { "Content-Type": "application/json" } : {}),
    },
    body: body ? JSON.stringify(body) : undefined,
  });
  if (!res.ok) {
    const err = await res.json().catch(() => ({}));
    throw Error(err.error?.message || "Aloqa xatosi " + res.status);
  }
  return res.status === 204 ? (undefined as T) : res.json();
}
export function upload(
  file: File,
  onProgress: (n: number) => void,
): Promise<Photo> {
  return new Promise((resolve, reject) => {
    const x = new XMLHttpRequest();
    x.open("POST", "/api/v1/media");
    if (token) x.setRequestHeader("Authorization", "Bearer " + token);
    x.upload.onprogress = (e) => {
      if (e.lengthComputable)
        onProgress(Math.round((e.loaded / e.total) * 100));
    };
    x.onerror = () => reject(Error("Aloqa uzildi"));
    x.onload = () => {
      try {
        const data = JSON.parse(x.responseText);
        if (x.status !== 201)
          throw Error(data.error?.message || "Yuklash xatosi");
        resolve({ ...data, description: "" });
      } catch (e) {
        reject(e);
      }
    };
    const data = new FormData();
    data.append("file", file);
    x.send(data);
  });
}
export async function allRecords(query = "") {
  const first = await api("/analogs?limit=100&" + query);
  const rows: Analog[] = [...first.data];
  for (let p = 2; p <= Math.ceil(first.total / 100); p++)
    rows.push(
      ...(await api("/analogs?limit=100&page=" + p + "&" + query)).data,
    );
  return rows;
}
