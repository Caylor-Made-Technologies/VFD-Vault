// Three made-up drives for trying the app. Marked as samples and removable from More. The settings
// are typical example values, not recommendations for any real machine.
import { newDrive, addRevision } from '../core/model.js';

export function sampleDrives(now = Date.now()) {
  const day = 864e5;
  const mk = (fields, revs) => {
    let d = { ...newDrive({ ...fields, sample: true }, now - 120 * day), sample: true };
    revs.forEach(([daysAgo, by, why, params], i) => { d = addRevision(d, { params, by, why, template: fields.template }, now - daysAgo * day + i).drive; });
    return d;
  };
  return [
    mk({ tag: 'VFD-101', area: 'Mill 2', brand: 'Invertek', model: 'Optidrive E3', catalog: 'ODE-3-440460-3F4A', serial: 'SAMPLE-0001', firmware: '3.10',
      lifecycle: { status: 'active', successor: '', checkedOn: new Date(now - 40 * day).toISOString().slice(0, 10) },
      motor: { hp: '30', volts: '460', fla: '36', hz: '60', rpm: '1775' }, notes: 'Sample drive. Feeds the roll stand. Keypad is on the panel door.', template: 'e3' }, [
      [90, 'Sample tech', 'Commissioned', [
        { code: 'P-01', name: 'Maximum Speed Limit', value: '60.0', unit: 'Hz' }, { code: 'P-02', name: 'Minimum Speed Limit', value: '20.0', unit: 'Hz' },
        { code: 'P-03', name: 'Acceleration Ramp Time', value: '10.0', unit: 's' }, { code: 'P-04', name: 'Deceleration Ramp Time', value: '10.0', unit: 's' },
        { code: 'P-07', name: 'Motor Rated Voltage', value: '460', unit: 'V' }, { code: 'P-08', name: 'Motor Rated Current', value: '36.0', unit: 'A' },
        { code: 'P-09', name: 'Motor Rated Frequency', value: '60', unit: 'Hz' }, { code: 'P-10', name: 'Motor Rated Speed', value: '1775', unit: 'rpm' }]],
      [12, 'Sample tech', 'Tripping on overcurrent at start; longer ramp', [
        { code: 'P-01', name: 'Maximum Speed Limit', value: '60.0', unit: 'Hz' }, { code: 'P-02', name: 'Minimum Speed Limit', value: '20.0', unit: 'Hz' },
        { code: 'P-03', name: 'Acceleration Ramp Time', value: '15.0', unit: 's' }, { code: 'P-04', name: 'Deceleration Ramp Time', value: '10.0', unit: 's' },
        { code: 'P-07', name: 'Motor Rated Voltage', value: '460', unit: 'V' }, { code: 'P-08', name: 'Motor Rated Current', value: '36.0', unit: 'A' },
        { code: 'P-09', name: 'Motor Rated Frequency', value: '60', unit: 'Hz' }, { code: 'P-10', name: 'Motor Rated Speed', value: '1775', unit: 'rpm' }]],
    ]),
    mk({ tag: 'VFD-204', area: 'Packing', brand: 'Allen-Bradley', model: 'PowerFlex 40', catalog: '22B-D010N104', serial: 'SAMPLE-0002',
      lifecycle: { status: 'discontinued', successor: 'PowerFlex 525', checkedOn: new Date(now - 30 * day).toISOString().slice(0, 10) },
      motor: { hp: '5', volts: '460', fla: '6.8', hz: '60', rpm: '1750' }, notes: 'Sample drive. Bag conveyor.', template: 'pf40' }, [
      [60, 'Sample tech', 'Copied from the keypad', [
        { code: 'P031', name: 'Motor NP Volts', value: '460', unit: 'V' }, { code: 'P032', name: 'Motor NP Hertz', value: '60', unit: 'Hz' },
        { code: 'P033', name: 'Motor OL Current', value: '6.8', unit: 'A' }, { code: 'P034', name: 'Minimum Freq', value: '0.0', unit: 'Hz' },
        { code: 'P035', name: 'Maximum Freq', value: '60.0', unit: 'Hz' }, { code: 'P036', name: 'Start Source', value: '2', unit: '' },
        { code: 'P039', name: 'Accel Time 1', value: '5.0', unit: 's' }, { code: 'P040', name: 'Decel Time 1', value: '5.0', unit: 's' }]],
    ]),
    mk({ tag: 'AHU-3 SF', area: 'Roof', brand: 'ABB', model: 'ACH580', serial: 'SAMPLE-0003', service: 'in-service',
      lifecycle: { status: 'unknown' }, motor: { hp: '15', volts: '480', fla: '18.2', hz: '60', rpm: '1770' }, notes: 'Sample drive. Supply fan.', template: 'acs580' }, []),
  ];
}
