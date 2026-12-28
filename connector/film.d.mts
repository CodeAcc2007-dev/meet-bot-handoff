export type FilmCode={title:string;body:string;note:string;seconds:number;code:string};
export const filmModel:string;
export function filmPrompt(request:string,facts?:string):string;
export function readFilm(answer:string):FilmCode;
export function renderFilm(chromium:unknown,muxPath:string|URL,draft:FilmCode):Promise<Buffer>;
