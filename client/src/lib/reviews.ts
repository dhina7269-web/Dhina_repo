import reviewsData from "@/data/reviews.json";

// Ratings from the IndiaMART listing: [name, place, date, stars, product, comment, reply].
export const reviewRows = reviewsData as [
  string,
  string,
  string,
  number,
  string,
  string,
  string,
][];

/** "User Satisfaction" on the IndiaMART listing, in percent. */
export const satisfaction: [string, number][] = [
  ["Response", 90],
  ["Quality", 100],
  ["Delivery", 100],
];
