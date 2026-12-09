// No binary floating-point multiplication for monetary calculation.
export function cents(value:unknown):value is number{return typeof value==="number"&&Number.isSafeInteger(value)&&value>=0&&value<=100_000_000_000;}
export function requireCents(value:unknown):number{if(!cents(value))throw Error("invalid_money");return value;}
export function safeNumber(value:bigint):number{if(value<BigInt(0)||value>BigInt(Number.MAX_SAFE_INTEGER))throw Error("money_overflow");return Number(value);}
export function roundRatio(n:bigint,d:bigint):bigint{if(n<BigInt(0)||d<=BigInt(0))throw Error("invalid_ratio");return (BigInt(2)*n+d)/(BigInt(2)*d);}
export function multiplyRate(amount:number,ppm:number):number{
 requireCents(amount);if(!Number.isSafeInteger(ppm)||ppm<0||ppm>1_000_000)throw Error("invalid_rate");
 return safeNumber(roundRatio(BigInt(amount)*BigInt(ppm),BigInt(1_000_000)));
}
export function addMoney(...values:number[]):number{return safeNumber(values.reduce((a,v)=>a+BigInt(requireCents(v)),BigInt(0)));}
