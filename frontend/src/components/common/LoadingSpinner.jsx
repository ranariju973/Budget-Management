import Loader from './Loader';
export default function LoadingSpinner() {
  return <div className="min-h-screen grid place-items-center"><Loader variant="spokes" label="Opening FinKart" /></div>;
}
