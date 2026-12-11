// Starter parameter lists, one per drive family. They name the settings techs most often change after
// a swap; they are not complete and not a substitute for the drive's manual. Codes and names follow the
// makers' published manuals; units are what the keypad shows. Anyone can add, rename or skip rows.

/** @typedef {{ code: string, name: string, unit?: string }} TemplateRow */
/** @typedef {{ id: string, label: string, match: RegExp, rows: TemplateRow[] }} Template */

/** @type {Template[]} */
export const TEMPLATES = [
  {
    id: 'pf525', label: 'Allen-Bradley PowerFlex 523 / 525', match: /power\s*flex\s*52[35]|\bpf\s*52[35]\b|25b-|25a-/i,
    rows: [
      { code: 'P031', name: 'Motor NP Volts', unit: 'V' },
      { code: 'P032', name: 'Motor NP Hertz', unit: 'Hz' },
      { code: 'P033', name: 'Motor OL Current', unit: 'A' },
      { code: 'P034', name: 'Motor NP FLA', unit: 'A' },
      { code: 'P035', name: 'Motor NP Poles' },
      { code: 'P036', name: 'Motor NP RPM', unit: 'rpm' },
      { code: 'P037', name: 'Motor NP Power', unit: 'kW' },
      { code: 'P039', name: 'Torque Perf Mode' },
      { code: 'P040', name: 'Autotune' },
      { code: 'P041', name: 'Accel Time 1', unit: 's' },
      { code: 'P042', name: 'Decel Time 1', unit: 's' },
      { code: 'P043', name: 'Minimum Freq', unit: 'Hz' },
      { code: 'P044', name: 'Maximum Freq', unit: 'Hz' },
      { code: 'P045', name: 'Stop Mode' },
      { code: 'P046', name: 'Start Source 1' },
      { code: 'P047', name: 'Speed Reference1' },
    ],
  },
  {
    id: 'pf40', label: 'Allen-Bradley PowerFlex 40', match: /power\s*flex\s*40\b|\bpf\s*40\b|22b-/i,
    rows: [
      { code: 'P031', name: 'Motor NP Volts', unit: 'V' },
      { code: 'P032', name: 'Motor NP Hertz', unit: 'Hz' },
      { code: 'P033', name: 'Motor OL Current', unit: 'A' },
      { code: 'P034', name: 'Minimum Freq', unit: 'Hz' },
      { code: 'P035', name: 'Maximum Freq', unit: 'Hz' },
      { code: 'P036', name: 'Start Source' },
      { code: 'P037', name: 'Stop Mode' },
      { code: 'P038', name: 'Speed Reference' },
      { code: 'P039', name: 'Accel Time 1', unit: 's' },
      { code: 'P040', name: 'Decel Time 1', unit: 's' },
      { code: 'P043', name: 'Motor OL Ret' },
    ],
  },
  {
    id: 'e3', label: 'Invertek Optidrive E3', match: /optidrive\s*e3|\bode-3|invertek.*\be3\b/i,
    rows: [
      { code: 'P-01', name: 'Maximum Speed Limit', unit: 'Hz' },
      { code: 'P-02', name: 'Minimum Speed Limit', unit: 'Hz' },
      { code: 'P-03', name: 'Acceleration Ramp Time', unit: 's' },
      { code: 'P-04', name: 'Deceleration Ramp Time', unit: 's' },
      { code: 'P-05', name: 'Stopping Mode' },
      { code: 'P-06', name: 'Energy Optimiser' },
      { code: 'P-07', name: 'Motor Rated Voltage', unit: 'V' },
      { code: 'P-08', name: 'Motor Rated Current', unit: 'A' },
      { code: 'P-09', name: 'Motor Rated Frequency', unit: 'Hz' },
      { code: 'P-10', name: 'Motor Rated Speed', unit: 'rpm' },
      { code: 'P-11', name: 'Voltage Boost', unit: '%' },
      { code: 'P-12', name: 'Primary Command Source' },
      { code: 'P-15', name: 'Digital Input Function Select' },
    ],
  },
  {
    id: 'acs580', label: 'ABB ACS580 / ACH580', match: /\bac[sh]\s*-?\s*580/i,
    rows: [
      { code: '99.04', name: 'Motor control mode' },
      { code: '99.06', name: 'Motor nominal current', unit: 'A' },
      { code: '99.07', name: 'Motor nominal voltage', unit: 'V' },
      { code: '99.08', name: 'Motor nominal frequency', unit: 'Hz' },
      { code: '99.09', name: 'Motor nominal speed', unit: 'rpm' },
      { code: '99.10', name: 'Motor nominal power', unit: 'kW' },
      { code: '99.13', name: 'ID run requested' },
      { code: '20.01', name: 'Ext1 commands' },
      { code: '21.03', name: 'Stop mode' },
      { code: '22.11', name: 'Ext1 speed ref1' },
      { code: '28.11', name: 'Ext1 frequency ref1' },
      { code: '23.12', name: 'Acceleration time 1', unit: 's' },
      { code: '23.13', name: 'Deceleration time 1', unit: 's' },
      { code: '28.72', name: 'Freq acceleration time 1', unit: 's' },
      { code: '28.73', name: 'Freq deceleration time 1', unit: 's' },
      { code: '30.11', name: 'Minimum speed', unit: 'rpm' },
      { code: '30.12', name: 'Maximum speed', unit: 'rpm' },
      { code: '30.13', name: 'Minimum frequency', unit: 'Hz' },
      { code: '30.14', name: 'Maximum frequency', unit: 'Hz' },
    ],
  },
  {
    id: 'yaskawa', label: 'Yaskawa GA500 / A1000 / V1000', match: /yaskawa|\bga500\b|\ba1000\b|\bv1000\b|\bga800\b/i,
    rows: [
      { code: 'A1-02', name: 'Control Method Selection' },
      { code: 'b1-01', name: 'Frequency Reference Selection 1' },
      { code: 'b1-02', name: 'Run Command Selection 1' },
      { code: 'b1-03', name: 'Stopping Method Selection' },
      { code: 'C1-01', name: 'Acceleration Time 1', unit: 's' },
      { code: 'C1-02', name: 'Deceleration Time 1', unit: 's' },
      { code: 'd2-01', name: 'Frequency Reference Upper Limit', unit: '%' },
      { code: 'd2-02', name: 'Frequency Reference Lower Limit', unit: '%' },
      { code: 'E1-01', name: 'Input Voltage Setting', unit: 'V' },
      { code: 'E1-04', name: 'Maximum Output Frequency', unit: 'Hz' },
      { code: 'E1-05', name: 'Maximum Voltage', unit: 'V' },
      { code: 'E1-06', name: 'Base Frequency', unit: 'Hz' },
      { code: 'E2-01', name: 'Motor Rated Current', unit: 'A' },
      { code: 'E2-11', name: 'Motor Rated Power', unit: 'kW' },
      { code: 'L1-01', name: 'Motor Overload Protection Selection' },
    ],
  },
  {
    id: 'danfoss', label: 'Danfoss VLT FC series', match: /danfoss|\bvlt\b|\bfc\s*(?:51|102|202|302)\b/i,
    rows: [
      { code: '1-20', name: 'Motor Power', unit: 'kW' },
      { code: '1-22', name: 'Motor Voltage', unit: 'V' },
      { code: '1-23', name: 'Motor Frequency', unit: 'Hz' },
      { code: '1-24', name: 'Motor Current', unit: 'A' },
      { code: '1-25', name: 'Motor Nominal Speed', unit: 'rpm' },
      { code: '1-29', name: 'Automatic Motor Adaptation (AMA)' },
      { code: '3-02', name: 'Minimum Reference' },
      { code: '3-03', name: 'Maximum Reference' },
      { code: '3-41', name: 'Ramp 1 Ramp Up Time', unit: 's' },
      { code: '3-42', name: 'Ramp 1 Ramp Down Time', unit: 's' },
      { code: '4-12', name: 'Motor Speed Low Limit', unit: 'Hz' },
      { code: '4-14', name: 'Motor Speed High Limit', unit: 'Hz' },
      { code: '5-10', name: 'Terminal 18 Digital Input' },
    ],
  },
  {
    id: 'generic', label: 'Any other drive (common settings)', match: /$^/,
    rows: [
      { code: '', name: 'Motor rated voltage', unit: 'V' },
      { code: '', name: 'Motor rated current (FLA)', unit: 'A' },
      { code: '', name: 'Motor rated frequency', unit: 'Hz' },
      { code: '', name: 'Motor rated speed', unit: 'rpm' },
      { code: '', name: 'Maximum frequency', unit: 'Hz' },
      { code: '', name: 'Minimum frequency', unit: 'Hz' },
      { code: '', name: 'Acceleration time', unit: 's' },
      { code: '', name: 'Deceleration time', unit: 's' },
      { code: '', name: 'Start / run command source' },
      { code: '', name: 'Speed reference source' },
      { code: '', name: 'Stop mode' },
    ],
  },
];

export const templateById = (id) => TEMPLATES.find((t) => t.id === id) || null;

/** Best starter list for a drive, from its brand, model and catalog number. Falls back to generic. */
export function suggestTemplate(drive) {
  const text = [drive?.brand, drive?.model, drive?.catalog].filter(Boolean).join(' ');
  return TEMPLATES.find((t) => t.match.test(text)) || templateById('generic');
}

/** Brand names offered while typing (free text is always allowed). */
export const BRANDS = ['Allen-Bradley', 'ABB', 'Yaskawa', 'Invertek', 'Danfoss', 'Siemens', 'Schneider Electric', 'Eaton', 'WEG', 'Mitsubishi', 'Hitachi', 'Lenze', 'Delta', 'Toshiba', 'Fuji', 'Control Techniques', 'SEW-Eurodrive', 'AutomationDirect', 'Franklin Electric'];
