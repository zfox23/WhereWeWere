/**
 * Band Class — the interview: a student asks the user about the era behind
 * them, so that what goes in the margin is worth reading.
 *
 *   evidenceOf        real things from the era to ask about, worked out here from the record
 *   interviewMessage  who's asking, and what's in their box
 *   interviewFrom     the interview in a reply: whatever it says of a thing that isn't in the box is dropped
 *
 * The LLM chooses among the things and writes the questions; it never names a
 * thing itself. Only the class's owner is asked, so real names are said here.
 */
import { type BandStats, type Character, type Exhibit, type Interview } from '../core';
import { type LifeContext } from './facts';
/** Somebody they were with in a span. */
export interface Company {
    name: string;
    /** How many of the things recorded they were there for. */
    times: number;
    /** YYYY-MM. */
    first: string;
    last: string;
}
/** Something to ask about. */
export interface Evidence {
    exhibit: Exhibit;
    /** More about it, for whoever asks. */
    hint: string;
}
/** The fewest things there must be to ask about, and the most to choose from. */
export declare const LEAST = 3;
export declare const exhibitKey: (e: Exhibit) => string;
/** The line of a note most worth asking about, as it was written. */
export declare function lineOf(text: string): string;
export declare function evidenceOf({ stats, life, company, asked }: {
    stats: BandStats;
    life: LifeContext | null;
    company: Company[];
    asked?: ReadonlySet<string>;
}): Evidence[];
export declare const INTERVIEW_SYSTEM = "You write the questions one student of an imaginary school band asks a real person.\n\nThe student is a version of that person from a parallel universe, made from one era of their life. They've been given a cardboard box of real things from that era, and they're trying to work out who this person was. They have got everything wrong. For each thing they have three theories, and the person sets them straight. It's a game: it should make the person laugh, and then make them want to tell the true story behind the thing.\n\nCHOOSE from THE BOX, by number, the 6 things most likely to have a story behind them. Mix the kinds: no more than two of one kind, at least one song if there is one. Put them in this order: something silly first, then closer and closer to the heart.\n\nFOR EACH THING\n- \"ask\": what the student says as they hold it up. 1-2 short sentences, under 200 characters, ending in a question or a baffled remark that can't be answered with yes or no. The person sees the thing itself and its numbers beside it, so don't read them out in full. Say what puzzles the student about it.\n- \"theories\": three wrong explanations, each under 80 characters, spoken to \"you\". Each should be specific, plausible for half a second, and funny in its own way: one nearly sensible, one grand, one absurd. They must be ABOUT this thing, not jokes that would fit anything.\n- \"reply\" to each: what the student says if the person taps it, under 140 characters. They're delighted, or alarmed, to be right, and then they ask for the detail that would make somebody write down what really happened (\"I KNEW it. How many geese?\").\n\nTHE LAST QUESTION, \"last\": the box is empty, and the student asks for what wasn't in it: something the person would want them to know about that time. One or two sentences, sincere, still in their voice. No theories.\n\nTHE VOICE is this student's own. A shy one apologises for each theory; a grand one announces them as findings; a tired one has them written on a receipt. Keep it up from \"hello\" to \"bye\". Plain words. The humour is dry, warm, and at the student's expense, never the person's.\n\nRULES\n- Use only what THE BOX says. Never add a fact, a number, a date or a name to it.\n- Never explain what the thing \"really\" meant, or guess right on purpose. The person tells you.\n- About a person: theories are about what the two of them were up to together. Nothing about looks, love, money, health or quarrels.\n- About a line they wrote: be curious about it. Never mock it.\n- Nothing about illness, death, therapy, breakups, or sleep.\n- A thing marked [a stretch of time] is a month that looked heavy. If you choose it, \"ask\" is quiet and kind, leaves them room to say nothing, doesn't say how anything looked or guess why, and \"theories\" is [].\n\nAN EXAMPLE of the tone, for a made-up thing (never reuse it): \"Caf\u00E9 Uno, 14 visits\"\n{ \"ask\": \"Fourteen times. Nobody needs fourteen coffees. What was going on in there?\", \"theories\": [{ \"text\": \"You worked there, badly.\", \"reply\": \"I knew it. What did you drop, and on whom?\" }, { \"text\": \"You were its rightful king.\", \"reply\": \"Your Majesty. Why did you leave the throne?\" }, { \"text\": \"Your home had been taken by geese.\", \"reply\": \"How many geese? Or was it something else you were staying away from?\" }] }\n\nReply with ONE JSON object and nothing else:\n{\n  \"hello\": \"who they are and what's in the box, in their voice: 1-2 sentences, under 220 characters\",\n  \"questions\": [{ \"n\": <number in the box>, \"ask\": \"...\", \"theories\": [{ \"text\": \"...\", \"reply\": \"...\" }, ... three] }, ... 6],\n  \"last\": \"...\",\n  \"bye\": \"what they say as they close the box, before the person looks over what they wrote: 1 sentence\"\n}";
export declare function interviewMessage(c: Character, box: Evidence[]): string;
/** The interview in a reply; null when there are too few good questions in it. */
export declare function interviewFrom(raw: unknown, box: Evidence[], id: string): Interview | null;
