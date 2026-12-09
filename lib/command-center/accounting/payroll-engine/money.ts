// No binary floating-point multiplication for monetary calculation.
export function cents(value:unknown):value is number{return typeof value==="number"&&Number.isSafeInteger(value)&&value>=0&&value<=100_000_000_000;}
export function requireCents(value:unknown):number{if(!cents(value))throw Error("invalid_money");return value;}
export function safeNumber(value:bigint):number{if(value<0n||value>BigInt(Number.MAX_SAFE_INTEGER))throw Error("money_overflow");return Number(value);}
export function roundRatio(n:bigint,d:bigint):bigint{if(n<0n||d<=0n)throw Error("invalid_ratio");return (2n*n+d)/(2n*d);}
export function multiplyRate(amount:number,ppm:number):number{
 requireCents(amount);if(!Number.isSafeInteger(ppm)||ppm<0||ppm>1_000_000)throw Error("invalid_rate");
 return safeNumber(roundRatio(BigInt(amount)*BigInt(ppm),1_000_000n));
}
export function addMoney(...values:number[]):number{return safeNumber(values.reduce((a,v)=>a+BigInt(requireCents(v)),0n));}
