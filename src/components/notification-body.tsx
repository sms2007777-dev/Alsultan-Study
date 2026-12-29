function toArabicDigits(value: string) {
  return value.replace(/\d/g, (digit) => "٠١٢٣٤٥٦٧٨٩"[Number(digit)] ?? digit);
}

function parseNotificationDate(body: string) {
  const match = body.match(/التاريخ(?: الميلادي)?:\s*(\d{1,4})[/-](\d{1,2})[/-](\d{1,4})/);
  if (!match) return null;

  const first = Number(match[1]);
  const second = Number(match[2]);
  const third = Number(match[3]);
  const year = first > 31 ? first : third;
  const month = second;
  const day = first > 31 ? third : first;
  const date = new Date(Date.UTC(year, month - 1, day, 12));
  if (
    date.getUTCFullYear() !== year ||
    date.getUTCMonth() !== month - 1 ||
    date.getUTCDate() !== day
  )
    return null;

  return { date, raw: match[0] };
}

function formatGregorianDate(date: Date) {
  const day = String(date.getUTCDate()).padStart(2, "0");
  const month = String(date.getUTCMonth() + 1).padStart(2, "0");
  return toArabicDigits(`${day}/${month}/${date.getUTCFullYear()}`);
}

function formatHijriDate(date: Date) {
  return new Intl.DateTimeFormat("ar-SA-u-ca-islamic-umalqura-nu-arab", {
    day: "numeric",
    month: "long",
    year: "numeric",
    timeZone: "UTC",
  }).format(date);
}

function Detail({ value }: { value: string }) {
  const separator = value.indexOf(":");
  if (separator < 0) return <span>{value}</span>;
  return (
    <span>
      <strong className="font-semibold text-foreground">{value.slice(0, separator)}:</strong>
      {value.slice(separator + 1)}
    </span>
  );
}

export function NotificationBody({ body }: { body: string }) {
  const clean = body.replace(/\s*\[[a-z]+:[^\]]*\]\s*$/i, "").trim();
  const parsedDate = parseNotificationDate(clean);
  const withoutDate = parsedDate
    ? clean
        .replace(parsedDate.raw, "")
        .replace(/\s*—\s*—\s*/g, " — ")
        .replace(/^\s*—|—\s*$/g, "")
        .trim()
    : clean;
  const details = withoutDate
    .split(/\s*—\s*/)
    .map((item) => item.trim())
    .filter(Boolean);

  return (
    <div className="mt-1 grid gap-1 text-sm text-muted-foreground">
      {details.map((detail, index) => (
        <Detail key={`${detail}-${index}`} value={detail} />
      ))}
      {parsedDate && (
        <>
          <span>
            <strong className="font-semibold text-foreground">التاريخ الميلادي:</strong>{" "}
            {formatGregorianDate(parsedDate.date)}
          </span>
          <span>
            <strong className="font-semibold text-foreground">التاريخ الهجري:</strong>{" "}
            {formatHijriDate(parsedDate.date)}
          </span>
        </>
      )}
    </div>
  );
}
