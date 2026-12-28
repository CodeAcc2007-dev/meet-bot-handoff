export const brandAssets:string[];
export type BrandImage={file:string;logo?:BrandImage;x:number;y:number;w:number;h:number;crop:number[]};
export type Block={text:string;x:number;y:number;w:number;h:number;pt:number;ink:string;serif:boolean;bold:boolean;font?:string};
export function brandFrame(title:string,body:string,source?:string):{background:string;image:BrandImage;blocks:Block[]};
export type FlowItem={name:string;detail:string};
export function flowFrame(title:string,body:string,flow:FlowItem[]):{background:string;blocks:Block[];image?:undefined};
