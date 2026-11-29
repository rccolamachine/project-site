import PageIntro from "@/components/PageIntro";
import TellMeHowClient from "./TellMeHowClient";
import "./tellmehow.css";

export const metadata = {
  title: "Tell Me How | rccolamachine",
  description:
    "Light up all six buttons. 150 levels, and every one has a different rule. Figuring out how is the game.",
};

// The game itself is plain JavaScript in /public/tellmehow (source of truth: the BrainGame
// project, synced in with `node tools/sync-to-site.js`). Progress is kept in the player's browser.
export default function TellMeHowPage() {
  return (
    <section className="page tmhPage">
      <PageIntro
        title="Tell Me How"
        lede="Light up all six buttons. That's the goal of every level. How you do it is different every time, and working out how is the whole game. 180 levels, from easy to devious. Some reach beyond the buttons: your keyboard, your browser, even other pages of this site."
      />
      {/* Level 41 lives here. View the source. */}
      <div hidden dangerouslySetInnerHTML={{ __html: "<!-- Tell Me How · Under the Hood · the order is 4 · 1 · 6 · 3 · 5 · 2 -->" }} />
      <TellMeHowClient />
    </section>
  );
}
