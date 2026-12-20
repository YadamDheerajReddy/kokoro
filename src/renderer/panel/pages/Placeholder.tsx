export function Placeholder(props: {
  title: string
  phase: string
  text: string
}): React.JSX.Element {
  return (
    <div className="p-5">
      <h1 className="text-lg font-semibold text-ink">{props.title}</h1>
      <div className="mt-4 rounded-2xl border border-dashed border-primary/30 bg-primary-soft/60 p-5 text-sm">
        <p className="text-body">{props.text}</p>
        <p className="mt-2 text-xs font-medium text-primary">Arrives in {props.phase}</p>
      </div>
    </div>
  )
}
