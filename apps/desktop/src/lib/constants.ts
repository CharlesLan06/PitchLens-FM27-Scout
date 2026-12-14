/**
 * CA / PA range for Football Manager players.  The backend schema already
 * validates `caMin/caMax/paMin/paMax` up to 200; the UI and IPC layer must not
 * clamp to 100.
 */
export { CA_PA_MAX } from '@shared/constants';
