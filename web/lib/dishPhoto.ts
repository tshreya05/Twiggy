/** Dish names repeat with a size: "Masala Dosa (Large)" and "Masala Dosa (Combo)" are the same food. */

/** Remove every "(...)" part, trim, lowercase, spaces to hyphens. */
export function dishSlug(name: string): string {
  return name
    .replace(/\([^)]*\)/g, " ")
    .trim()
    .toLowerCase()
    .split(/\s+/)
    .filter(Boolean)
    .join("-");
}

/** The 46 foods in the dataset. All of them have a photo. */
export const PHOTO_FOODS: readonly string[] = [
  "Aloo Paratha",
  "Bhel Puri",
  "Butter Chicken",
  "Chettinad Chicken",
  "Chicken Kathi Roll",
  "Chilli Paneer",
  "Chocolate Brownie",
  "Chole Bhature",
  "Crab Masala",
  "Dabeli",
  "Dal Makhani",
  "Egg Biryani",
  "Egg Fried Rice",
  "Fish Fry",
  "Fruit Custard",
  "Grilled Chicken Bowl",
  "Gulab Jamun",
  "Hyderabadi Chicken Biryani",
  "Idli Sambar",
  "Jeera Rice",
  "Kadai Paneer",
  "Kung Pao Chicken",
  "Lemon Rice",
  "Masala Dosa",
  "Medu Vada",
  "Millet Khichdi",
  "Mutton Biryani",
  "Mysore Masala Dosa",
  "Paneer Biryani",
  "Paneer Butter Masala",
  "Paneer Tikka Salad",
  "Pani Puri",
  "Pav Bhaji",
  "Peanut Chikki",
  "Prawn Curry",
  "Quinoa Salad",
  "Rasmalai",
  "Rava Upma",
  "Rogan Josh",
  "Schezwan Fried Rice",
  "Sprouts Chaat",
  "Vada Pav",
  "Veg Dum Biryani",
  "Veg Hakka Noodles",
  "Veg Manchurian",
  "Veg Thali",
];

/**
 * Slugs that have a file in public/dishes. A photo must not show an allergen the dataset doesn't list for that
 * dish (nuts, cheese): for someone with an allergy it would contradict the card.
 * Keep in step with that folder and its CREDITS.md.
 */
export const PHOTO_SLUGS: ReadonlySet<string> = new Set<string>([
  "aloo-paratha",
  "bhel-puri",
  "butter-chicken",
  "chettinad-chicken",
  "chicken-kathi-roll",
  "chilli-paneer",
  "chocolate-brownie",
  "chole-bhature",
  "crab-masala",
  "dabeli",
  "dal-makhani",
  "egg-biryani",
  "egg-fried-rice",
  "fish-fry",
  "fruit-custard",
  "grilled-chicken-bowl",
  "gulab-jamun",
  "hyderabadi-chicken-biryani",
  "idli-sambar",
  "jeera-rice",
  "kadai-paneer",
  "kung-pao-chicken",
  "lemon-rice",
  "masala-dosa",
  "medu-vada",
  "millet-khichdi",
  "mutton-biryani",
  "mysore-masala-dosa",
  "paneer-biryani",
  "paneer-butter-masala",
  "paneer-tikka-salad",
  "pani-puri",
  "pav-bhaji",
  "peanut-chikki",
  "prawn-curry",
  "quinoa-salad",
  "rasmalai",
  "rava-upma",
  "rogan-josh",
  "schezwan-fried-rice",
  "sprouts-chaat",
  "vada-pav",
  "veg-dum-biryani",
  "veg-hakka-noodles",
  "veg-manchurian",
  "veg-thali",
]);

/** `/dishes/<slug>.webp` when we have that photo, otherwise null. */
export function dishPhoto(name: string): string | null {
  const slug = dishSlug(name);
  return slug && PHOTO_SLUGS.has(slug) ? `/dishes/${slug}.webp` : null;
}

const SIZES = new Set(["regular", "large", "small", "medium", "special", "combo", "mini", "half", "full"]);

/**
 * Splits "Masala Dosa (Large)" into `{ title: "Masala Dosa", size: "Large" }`. Only a trailing
 * parenthesised size is split off; other parts such as "(Coastal)" stay in the title.
 */
export function splitDishName(name: string): { title: string; size: string | null } {
  const m = /^(.*?)\s*\(([^()]*)\)\s*$/.exec(name);
  if (m && SIZES.has(m[2]!.trim().toLowerCase())) return { title: m[1]!.trim() || name, size: m[2]!.trim() };
  return { title: name, size: null };
}