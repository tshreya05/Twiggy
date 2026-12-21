export function UserMessage({ text }: { text: string }) {
  return (
    <div className="rise flex justify-end">
      <p className="max-w-[85%] whitespace-pre-wrap break-words rounded-sm bg-paper-2 px-3 py-2 text-ink">{text}</p>
    </div>
  );
}
