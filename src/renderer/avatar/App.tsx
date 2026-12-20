// Phase 0 placeholder for the avatar window. The real pixel-art sprite, bubble, drag and
// click-through hit-testing are built in Phase 1 (TRD §4.1, UI/UX Brief §2).
export default function App(): React.JSX.Element {
  return (
    <div className="avatar-stage">
      <div className="placeholder-blob" aria-label="Kokoro placeholder" />
    </div>
  )
}
