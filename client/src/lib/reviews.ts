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
