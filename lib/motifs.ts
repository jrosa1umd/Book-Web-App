/** Cover art on an 84 by 122 page: a big shape and a second one, each with its color. No color means the cover's ink. */
export type Art = { a: string; ca?: string; b: string; cb?: string };
export const ART: Record<string, Art> = {
  lighthouse: { a: "M0 74L84 50V88Z", ca: "#ffd86b", b: "M34 122L38 78H50L54 122ZM37 67h14v10H37z" },
  ferry: { a: "M42 56a24 24 0 1 0 .1 0z", ca: "#ff4b3a", b: "M0 90Q21 82 42 90T84 90V122H0Z", cb: "#2b3350" },
  jar: { a: "M28 66h28v6h4v42q0 8-8 8H32q-8 0-8-8V72h4z", ca: "#5a0f33", b: "M36 90a5 5 0 1 0 .1 0zM48 82a4 4 0 1 0 .1 0zM47 99a6 6 0 1 0 .1 0z", cb: "#ffd86b" },
  bee: { a: "M42 60l22 12.500v25L42 110 20 97.500v-25z", b: "M42 73l11 6.300v12.500L42 98l-11-6.200V79.300z", cb: "#f5b91e" },
  cello: { a: "M42 58c14 0 16 10 12 18-3 6 6 10 6 22 0 14-8 21-18 21s-18-7-18-21c0-12 9-16 6-22-4-8-2-18 12-18z", ca: "#ffb3c7", b: "M40.500 48h3v58h-3z", cb: "#3a0d47" },
  moon: { a: "M42 54a20 20 0 1 0 20 22 16 16 0 0 1-20-22z", b: "M0 104Q14 96 28 104T56 104T84 104V122H0Z", cb: "rgba(255,255,255,.22)" },
  books: { a: "M16 108h52v14H16zM22 80h44v13H22z", b: "M18 94h46v13H18zM30 66h32v13H30z", cb: "#ffd86b" },
  mask: { a: "M18 62q24 10 48 0 2 36-24 50Q16 98 18 62z", b: "M26 77q6-6 12 0-6 5-12 0zM46 77q6-6 12 0-6 5-12 0z", cb: "#5a0a1c" },
  key: { a: "M42 60a15 15 0 1 0 .1 0zM39 88h7v30h-7z", b: "M42 69a6 6 0 1 0 .1 0zM46 102h10v5H46zM46 111h7v5h-7z", cb: "#ff3350" },
  heart: { a: "M42 116C10 90 14 66 28 64c8-1 12 5 14 10 2-5 6-11 14-10 14 2 18 26-14 52z", b: "M0 96Q30 78 44 92T84 84V87Q58 102 43 95T0 99Z", cb: "#ff3350" },
  door: { a: "M24 122V74q0-16 18-16t18 16v48z", b: "M52 96a3 3 0 1 0 .1 0zM0 118h84v4H0z", cb: "#ff3350" },
  sun: { a: "M42 70a22 22 0 1 0 .1 0z", b: "M0 104H84V108H0ZM0 112H84V115H0Z", cb: "rgba(0,0,0,.3)" },
};
