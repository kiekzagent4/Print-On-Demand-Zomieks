type TrackOrderFooterSectionProps = {
  trackOrderRef: string;
  trackOrderStatus: string;
  trackOrderResult: string;
  onTrackOrderRefChange: (value: string) => void;
  onTrackOrder: () => void;
};

export function TrackOrderFooterSection({
  trackOrderRef,
  trackOrderStatus,
  trackOrderResult,
  onTrackOrderRefChange,
  onTrackOrder
}: TrackOrderFooterSectionProps) {
  return (
    <footer className="card footer">
      <h2>Footer + Track Order</h2>
      <div className="footer-controls">
        <input
          placeholder="Enter order reference"
          value={trackOrderRef}
          onChange={(event) => onTrackOrderRefChange(event.target.value)}
        />
        <button type="button" onClick={onTrackOrder}>
          Track order
        </button>
      </div>
      {trackOrderStatus && <p>Track status: {trackOrderStatus}</p>}
      {trackOrderResult && <p>{trackOrderResult}</p>}
    </footer>
  );
}
