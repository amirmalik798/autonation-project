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
  if (value === BigInt(0)) return "zero";
  const parts: string[] = [];
  let remaining = value;
  let scaleIndex = 0;
  while (remaining > BigInt(0)) {
    const group = Number(remaining % BigInt(1000));
    if (group > 0) {
      const words = underOneThousand(group);
      const scale = scales[scaleIndex];
      parts.unshift(scale ? words + " " + scale : words);
    }
    remaining /= BigInt(1000);
    scaleIndex += 1;
  }
  return parts.join(" ");
}

export function amountToWords(amount: string | number | null | undefined, currencyCode: string): string {
  const raw = amount == null ? "" : String(amount).trim();
  const match = /^(\d+)(?:\.(\d{1,2}))?$/.exec(raw);
  if (!match) return "";

  const whole = BigInt(match[1]);
  const minor = BigInt((match[2] || "").padEnd(2, "0") || "0");
  const cents = whole * BigInt(100) + minor;
  if (cents <= BigInt(0) || cents > BigInt("99999999999999")) return "";

  const majorUnits = cents / BigInt(100);
  const minorUnits = cents % BigInt(100);
  const currency = currencyNames[currencyCode] || {
    singular: currencyCode,
    plural: currencyCode,
    minorSingular: "minor unit",
    minorPlural: "minor units",
  };
  let wording = integerToWords(majorUnits) + " " +
    (majorUnits === BigInt(1) ? currency.singular : currency.plural);

  if (minorUnits > BigInt(0)) {
    wording += " and " + integerToWords(minorUnits) + " " +
      (minorUnits === BigInt(1) ? currency.minorSingular : currency.minorPlural);
  }

  return wording.charAt(0).toUpperCase() + wording.slice(1) + " only.";
}
