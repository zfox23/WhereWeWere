/** Band Class — how skis or a snowboard look: one of the designs, and its colours (art/boards.ts). */
import { type BoardKind, type Finish } from './art/boards';
export declare function BoardEditor({ kind, finish, onChange }: {
    kind: BoardKind;
    finish: Finish;
    onChange: (f: Finish) => void;
}): import("react").JSX.Element;
