// Three made-up drives for trying the app. Marked as samples and removable from More. The settings
// are typical example values, not recommendations for any real machine.
import { newDrive, addRevision, setIo, putFault, addCheck, currentParams, uid } from '../core/model.js';

const isoDay = (t) => new Date(t).toISOString().slice(0, 10);

export function sampleDrives(now = Date.now()) {
  const day = 864e5;
  const mk = (fields, revs, extra = {}) => {
    let d = { ...newDrive({ ...fields, sample: true }, now - 120 * day), sample: true };
    revs.forEach(([daysAgo, by, why, params, label], i) => { d = addRevision(d, { params, by, why, template: fields.template, label }, now - daysAgo * day + i).drive; });
    if (extra.io) d = setIo(d, extra.io.map(([kind, point, func, note]) => ({ id: uid(), kind, point, func, note })), now - 89 * day);
    for (const [daysAgo, code, when, note] of extra.faults || []) d = putFault(d, { id: uid(), on: isoDay(now - daysAgo * day), code, when, note, by: 'Sample tech' }, now - daysAgo * day);
    if (extra.checkedDaysAgo) d = addCheck(d, { by: 'Sample tech', checked: currentParams(d).length, different: 0, skipped: 0, revision: d.revisions.at(-1)?.id }, now - extra.checkedDaysAgo * day);
    return d;
  };
  return [
    mk({ tag: 'VFD-101', area: 'Mill 2', brand: 'Invertek', model: 'Optidrive E3', catalog: 'ODE-3-440460-3F4A', serial: 'SAMPLE-0001', firmware: '3.10',
      lifecycle: { status: 'active', successor: '', checkedOn: new Date(now - 40 * day).toISOString().slice(0, 10) },
      motor: { hp: '30', volts: '460', fla: '36', hz: '60', rpm: '1775' }, notes: 'Sample drive. Feeds the roll stand. Keypad is on the panel door.', template: 'e3', critical: true }, [
      [90, 'Sample tech', 'Commissioned', [
        { code: 'P-01', name: 'Maximum Speed Limit', value: '60.0', unit: 'Hz' }, { code: 'P-02', name: 'Minimum Speed Limit', value: '20.0', unit: 'Hz' },
        { code: 'P-03', name: 'Acceleration Ramp Time', value: '10.0', unit: 's' }, { code: 'P-04', name: 'Deceleration Ramp Time', value: '10.0', unit: 's' },
        { code: 'P-07', name: 'Motor Rated Voltage', value: '460', unit: 'V' }, { code: 'P-08', name: 'Motor Rated Current', value: '36.0', unit: 'A' },
        { code: 'P-09', name: 'Motor Rated Frequency', value: '60', unit: 'Hz' }, { code: 'P-10', name: 'Motor Rated Speed', value: '1775', unit: 'rpm' }], 'commissioned'],
      [12, 'Sample tech', 'Tripping on overcurrent at start; longer ramp', [
        { code: 'P-01', name: 'Maximum Speed Limit', value: '60.0', unit: 'Hz' }, { code: 'P-02', name: 'Minimum Speed Limit', value: '20.0', unit: 'Hz' },
        { code: 'P-03', name: 'Acceleration Ramp Time', value: '15.0', unit: 's' }, { code: 'P-04', name: 'Deceleration Ramp Time', value: '10.0', unit: 's' },
        { code: 'P-07', name: 'Motor Rated Voltage', value: '460', unit: 'V' }, { code: 'P-08', name: 'Motor Rated Current', value: '36.0', unit: 'A' },
        { code: 'P-09', name: 'Motor Rated Frequency', value: '60', unit: 'Hz' }, { code: 'P-10', name: 'Motor Rated Speed', value: '1775', unit: 'rpm' }], 'as-left'],
    ], {
      io: [['terminal', 'T2 (DI1)', 'Run forward from the PLC', 'Wire 104'], ['terminal', 'T6 (AI1)', 'Speed reference 4-20 mA', 'Shielded pair, shield at drive end'],
        ['terminal', 'T14/T15', 'Fault relay to the PLC', 'Opens on trip'], ['comms', 'Modbus address', '3', '9600 baud (sample)']],
      faults: [[30, 'O-I', 'start', 'Sample entry. Tripped on start with a full roll. Ramp was too short.'], [12, 'O-I', 'start', 'Sample entry. Tripped again; accel ramp raised to 15 s.']],
      checkedDaysAgo: 11,
    }),
    mk({ tag: 'VFD-204', area: 'Packing', brand: 'Allen-Bradley', model: 'PowerFlex 40', catalog: '22B-D010N104', serial: 'SAMPLE-0002',
      lifecycle: { status: 'discontinued', successor: 'PowerFlex 525', checkedOn: new Date(now - 30 * day).toISOString().slice(0, 10) },
      motor: { hp: '5', volts: '460', fla: '6.8', hz: '60', rpm: '1750' }, notes: 'Sample drive. Bag conveyor.', template: 'pf40' }, [
      [60, 'Sample tech', 'Copied from the keypad', [
        { code: 'P031', name: 'Motor NP Volts', value: '460', unit: 'V' }, { code: 'P032', name: 'Motor NP Hertz', value: '60', unit: 'Hz' },
        { code: 'P033', name: 'Motor OL Current', value: '6.8', unit: 'A' }, { code: 'P034', name: 'Minimum Freq', value: '0.0', unit: 'Hz' },
        { code: 'P035', name: 'Maximum Freq', value: '60.0', unit: 'Hz' }, { code: 'P036', name: 'Start Source', value: '2', unit: '' },
        { code: 'P039', name: 'Accel Time 1', value: '5.0', unit: 's' }, { code: 'P040', name: 'Decel Time 1', value: '5.0', unit: 's' }], 'as-found'],
    ], { faults: [[45, 'F005', 'stop', 'Sample entry. OverVoltage on a fast stop of the full conveyor.']] }),
    mk({ tag: 'AHU-3 SF', area: 'Roof', brand: 'ABB', model: 'ACH580', serial: 'SAMPLE-0003', service: 'in-service',
      lifecycle: { status: 'unknown' }, motor: { hp: '15', volts: '480', fla: '18.2', hz: '60', rpm: '1770' }, notes: 'Sample drive. Supply fan.', template: 'acs580' }, []),
  ];
}
