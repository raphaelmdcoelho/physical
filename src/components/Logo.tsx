export default function Logo({ big }: { big?: boolean }) {
  return (
    <div className={`logo ${big ? 'big' : ''}`}>
      <img src="/favicon.svg" alt="" />
      <span>Physcal</span>
    </div>
  );
}
