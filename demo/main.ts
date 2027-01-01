import { createTripScreen } from '../src/screen/trip-screen';
import { DemoTrip } from './demo-trip';
import './style.css';

const trip = new DemoTrip();
for (const id of ['ira', 'max']) {
  const phone = document.getElementById(id);
  if (!phone) throw new Error(`The page has no #${id}`);
  const screen = createTripScreen(phone, trip.connect(id));
  trip.onChange(() => void screen.refresh());
}
