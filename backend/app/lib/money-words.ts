const smallWords = [
  "zero", "one", "two", "three", "four", "five", "six", "seven", "eight", "nine",
  "ten", "eleven", "twelve", "thirteen", "fourteen", "fifteen", "sixteen", "seventeen",
  "eighteen", "nineteen",
];
const tensWords = ["", "", "twenty", "thirty", "forty", "fifty", "sixty", "seventy", "eighty", "ninety"];
const scales = ["", "thousand", "million", "billion"];

const currencyNames: Record<string, {
  singular: string;
  plural: string;
  minorSingular: string;
  minorPlural: string;
}> = {
  RWF: { singular: "Rwandan franc", plural: "Rwandan francs", minorSingular: "centime", minorPlural: "centimes" },
  USD: { singular: "US dollar", plural: "US dollars", minorSingular: "cent", minorPlural: "cents" },
  EUR: { singular: "euro", plural: "euros", minorSingular: "cent", minorPlural: "cents" },
  GBP: { singular: "British pound", plural: "British pounds", minorSingular: "penny", minorPlural: "pence" },
};

function underOneThousand(value: number): string {
  const parts: string[] = [];
  const hundreds = Math.floor(value / 100);
  const remainder = value % 100;
  if (hundreds > 0) parts.push(smallWords[hundreds] + " hundred");
  if (remainder > 0) {
    if (remainder < 20) {
      parts.push(smallWords[remainder]);
    } else {
      const tens = Math.floor(remainder / 10);
      const units = remainder % 10;
      parts.push(tensWords[tens] + (units ? "-" + smallWords[units] : ""));
    }
  }
  return parts.join(" ");
}

function integerToWords(value: bigint): string {
  if (value === 0n) return "zero";
  const parts: string[] = [];
  let remaining = value;
  let scaleIndex = 0;
  while (remaining > 0n) {
    const group = Number(remaining % 1000n);
    if (group > 0) {
      const words = underOneThousand(group);
      const scale = scales[scaleIndex];
      parts.unshift(scale ? words + " " + scale : words);
    }
    remaining /= 1000n;
    scaleIndex += 1;
  }
  return parts.join(" ");
}

export function amountToWords(amount: string | number | null | undefined, currencyCode: string): string {
  const raw = amount == null ? "" : String(amount).trim();
  const match = /^(\\d+)(?:\\.(\\d{1,2}))?$/.exec(raw);
  if (!match) return "";

  const whole = BigInt(match[1]);
  const minor = BigInt((match[2] || "").padEnd(2, "0") || "0");
  const cents = whole * 100n + minor;
  if (cents <= 0n || cents > 99999999999999n) return "";

  const majorUnits = cents / 100n;
  const minorUnits = cents % 100n;
  const currency = currencyNames[currencyCode] || {
    singular: currencyCode,
    plural: currencyCode,
    minorSingular: "minor unit",
    minorPlural: "minor units",
  };
  let wording = integerToWords(majorUnits) + " " +
    (majorUnits === 1n ? currency.singular : currency.plural);

  if (minorUnits > 0n) {
    wording += " and " + integerToWords(minorUnits) + " " +
      (minorUnits === 1n ? currency.minorSingular : currency.minorPlural);
  }

  return wording.charAt(0).toUpperCase() + wording.slice(1) + " only.";
}
