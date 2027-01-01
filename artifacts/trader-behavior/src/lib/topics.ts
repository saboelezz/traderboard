/**
 * What someone can write to us about on the Contact page (pages/Contact.tsx). The server knows the same ids and names
 * (TOPICS in api-python/traderboard/contact.py) and puts the name into the subject of the email.
 */
export const TOPICS = [
  { id: "joining", name: "Joining or signing in", ask: "What would you like to know, or what didn’t work?" },
  { id: "uses", name: "What TraderBoard can do", ask: "What would you like to know?" },
  { id: "privacy", name: "Data and privacy", ask: "What would you like to know?" },
  { id: "plans", name: "Plans and prices", ask: "What would you like to know?" },
  { id: "problem", name: "Something doesn’t work", ask: "What went wrong, and what were you doing?" },
  { id: "idea", name: "An idea", ask: "What would you like TraderBoard to do?" },
  { id: "together", name: "Working together", ask: "Who are you, and what do you have in mind?" },
  { id: "other", name: "Something else", ask: "What would you like to know?" },
] as const;
export type About = (typeof TOPICS)[number]["id"];
