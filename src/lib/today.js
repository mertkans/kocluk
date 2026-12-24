import { format } from 'date-fns';

// Kullanıcının saatine göre bugün (yyyy-MM-dd). toISOString UTC verdiği için 00.00–03.00 arasında dünü gösteriyordu.
export const todayLocal = () => format(new Date(), 'yyyy-MM-dd');
