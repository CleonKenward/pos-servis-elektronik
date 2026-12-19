const paths = {
  "arrow-left": "m12 19-7-7 7-7M5 12h14",
  "arrow-right": "M5 12h14m-7-7 7 7-7 7",
  "chevron-right": "m9 18 6-6-6-6",
  "chevrons-up-down": "m8 9 4-4 4 4m-8 6 4 4 4-4",
  search: "M21 21l-4.3-4.3M19 11a8 8 0 1 1-16 0 8 8 0 1 1 16 0Z",
  plus: "M12 5v14M5 12h14",
  list: "M8 6h12M8 12h12M8 18h12M4 6h.01M4 12h.01M4 18h.01",
  chart: "M4 4v16h16M9 16v-4m5 4V9m5 7V6",
  "log-out": "M10 17l5-5-5-5m5 5H3m9-9h7a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2h-7",
  wrench: "M14.7 6.3a1 1 0 0 0 0 1.4l1.6 1.6a1 1 0 0 0 1.4 0l3.8-3.8a6 6 0 0 1-7.8 7.8l-6.8 6.8a2.1 2.1 0 0 1-3-3l6.8-6.8a6 6 0 0 1 7.8-7.8l-3.8 3.8Z",
  package: "m12 3 9 5v8l-9 5-9-5V8l9-5Zm0 9 9-4M3 8l9 4v9M7.5 5.5l9 4.5v3",
  camera: "M14.5 4h-5L7 7H4a2 2 0 0 0-2 2v9a2 2 0 0 0 2 2h16a2 2 0 0 0 2-2V9a2 2 0 0 0-2-2h-3l-2.5-3ZM16 13a4 4 0 1 1-8 0 4 4 0 1 1 8 0Z",
  image: "M5 3h14a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2Zm16 13-5-5-9 10M10 8a1.5 1.5 0 1 1-3 0 1.5 1.5 0 1 1 3 0Z",
  check: "m5 12 4 4L19 6",
  "check-circle": "m8 12 2.5 2.5L16 9m6 3a10 10 0 1 1-20 0 10 10 0 1 1 20 0Z",
  clock: "M12 7v5l3 2m7-2a10 10 0 1 1-20 0 10 10 0 1 1 20 0Z",
  calendar: "M4 5h16a1 1 0 0 1 1 1v14a1 1 0 0 1-1 1H4a1 1 0 0 1-1-1V6a1 1 0 0 1 1-1Zm12-2v4M8 3v4m-5 3h18",
  "alert-circle": "M12 8v4m0 4h.01M22 12a10 10 0 1 1-20 0 10 10 0 1 1 20 0Z",
  x: "m6 6 12 12M18 6 6 18",
  wallet: "M20 8V6a2 2 0 0 0-2-2H5a2 2 0 0 0-2 2v12a2 2 0 0 0 2 2h13a2 2 0 0 0 2-2v-2M3 6a2 2 0 0 0 2 2h15m-4 0h4a2 2 0 0 1 2 2v4a2 2 0 0 1-2 2h-4a4 4 0 0 1 0-8Zm1 4h.01",
  "qr-code": "M3 3h7v7H3zm11 0h7v7h-7zM3 14h7v7H3zm11 0h3v3h4m0-3v.01M14 21v.01m3 0h4v-4M6.5 6.5h.01m11 0h.01m-11 11h.01",
  copy: "M8 16H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v3m-6 0h9a2 2 0 0 1 2 2v9a2 2 0 0 1-2 2h-9a2 2 0 0 1-2-2v-9a2 2 0 0 1 2-2Z",
  phone: "M5 3h3l2 5-3 2a14 14 0 0 0 7 7l2-3 5 2v3a2 2 0 0 1-2 2A18 18 0 0 1 3 5a2 2 0 0 1 2-2Z",
  volume: "M11 5 6 9H3v6h3l5 4V5Zm5 4a4 4 0 0 1 0 6m3-9a8 8 0 0 1 0 12",
  "volume-off": "M11 5 6 9H3v6h3l5 4V5Zm5 5 5 5m0-5-5 5",
  inbox: "M22 12l-4-7H6l-4 7v7a1 1 0 0 0 1 1h18a1 1 0 0 0 1-1v-7ZM2 12h6l2 3h4l2-3h6",
  loader: "M21 12a9 9 0 1 1-9-9",
  history: "M3 12a9 9 0 1 1 2.6 6.4M3 5v7h7m2-5v5l3 2",
  refresh: "M20 7v5h-5M4 17v-5h5m-4.4-3A7.5 7.5 0 0 1 17 6l3 6M4 12l3 6a7.5 7.5 0 0 0 12.4-3",
  "external-link": "M13 5h6v6m0-6-9 9m9 0v5H5V5h5",
  "file-text": "M13 3H6a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V10l-7-7Zm0 0v7h7M8 14h8m-8 3h6",
  upload: "M12 16V4m-5 5 5-5 5 5M4 16v4a1 1 0 0 0 1 1h14a1 1 0 0 0 1-1v-4",
  banknote: "M3 5h18a1 1 0 0 1 1 1v12a1 1 0 0 1-1 1H3a1 1 0 0 1-1-1V6a1 1 0 0 1 1-1Zm3 7h.01m12 0h.01M15 12a3 3 0 1 1-6 0 3 3 0 1 1 6 0Z",
  eye: "M2 12s3.6-6 10-6 10 6 10 6-3.6 6-10 6-10-6-10-6Zm13 0a3 3 0 1 1-6 0 3 3 0 1 1 6 0Z",
  "eye-off": "M3 3l18 18M10.6 6.1A11 11 0 0 1 12 6c6.4 0 10 6 10 6a15 15 0 0 1-2.5 3m-2.7 2A10.2 10.2 0 0 1 12 18C5.6 18 2 12 2 12a16 16 0 0 1 4.2-4.2m3.6 2.1A3 3 0 0 0 14 14",
  lock: "M6 10h12a2 2 0 0 1 2 2v7a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2v-7a2 2 0 0 1 2-2Zm2 0V7a4 4 0 0 1 8 0v3m-4 5v2",
  mail: "M4 5h16a2 2 0 0 1 2 2v10a2 2 0 0 1-2 2H4a2 2 0 0 1-2-2V7a2 2 0 0 1 2-2Zm-2 2 10 7 10-7",
} as const;

export type IconName = keyof typeof paths;

export function Icon({ name, className }: { name: IconName; className?: string }) {
  return (
    <svg
      aria-hidden="true"
      className={className}
      viewBox="0 0 24 24"
      width="24"
      height="24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.7"
      strokeLinecap="round"
      strokeLinejoin="round"
    >
      <path d={paths[name]} />
    </svg>
  );
}
