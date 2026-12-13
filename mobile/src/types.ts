export type Mode = 'checkout' | 'return' | 'inventory';

export type Rental = {
  id: string;
  passId: string;
  outTime: string;
  dueDate?: string;
  status: string;
};

export type GearItem = {
  barcode: string;
  type?: string;
  size?: string;
  status?: string;
  passId?: string;
  rentalId?: string;
  outTime?: string;
  dueDate?: string;
  overdue?: boolean;
  endOfLifeDate?: string;
};

export type Stats = {
  totalOut: number;
  openRentals: number;
  lastAction: string;
  dueToday?: number;
  dueTomorrow?: number;
  pastDue?: number;
  available?: number;
  pending?: number;
  nextDueDate?: string;
};

export type RentalItem = { id: string; rentalId: string; passId: string; gearId: string; gearType?: string; size?: string; status: string; returnTime?: string };

export type PendingRental = {
  id: string;
  guestName: string;
  guestAge: number;
  passId: string | null;
  dueDate: string;
  gear: string[];
  revision: number;
};
