import type {Meeting,Turn} from "../src/sales-analysis.ts";
import type {Point} from "../src/debrief.ts";
type Row=Turn & {turn:number;offset:number;anchor:string;label:string};
export function dialogue(meeting:Meeting):Row[];
export function speakerLabel(turn:Turn):string;
export function recap(meeting:Meeting):{rows:Row[];story:Row[];excerpts:boolean;points:Point[]};
export function pointAnchor(point:Point):string;
