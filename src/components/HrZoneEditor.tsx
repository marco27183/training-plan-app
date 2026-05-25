import { useState } from 'react';
import type { HrZone } from '../services/hrZones';
import { DEFAULT_HR_ZONES, saveHrZones } from '../services/hrZones';

interface HrZoneEditorProps {
  zones: HrZone[];
  onSave: (zones: HrZone[]) => void;
  onClose: () => void;
}

export function HrZoneEditor({ zones, onSave, onClose }: HrZoneEditorProps) {
  const [editZones, setEditZones] = useState<HrZone[]>(zones.map(z => ({ ...z })));

  function handleChange(index: number, field: 'min' | 'max' | 'label', value: string) {
    setEditZones(prev => {
      const updated = [...prev];
      if (field === 'label') {
        updated[index] = { ...updated[index], label: value };
      } else {
        updated[index] = { ...updated[index], [field]: parseInt(value) || 0 };
      }
      return updated;
    });
  }

  function handleSave() {
    saveHrZones(editZones);
    onSave(editZones);
    onClose();
  }

  function handleReset() {
    setEditZones(DEFAULT_HR_ZONES.map(z => ({ ...z })));
  }

  return (
    <div className="hr-zone-editor">
      <div className="hr-zone-editor__header">
        <h3 className="hr-zone-editor__title">Heart Rate Zones</h3>
        <button
          type="button"
          className="hr-zone-editor__close"
          onClick={onClose}
          aria-label="Close zone editor"
        >
          ✕
        </button>
      </div>

      <div className="hr-zone-editor__zones">
        {editZones.map((zone, index) => (
          <div key={zone.name} className="hr-zone-editor__zone-row">
            <span
              className="hr-zone-editor__color-dot"
              style={{ backgroundColor: zone.color }}
            />
            <input
              type="text"
              value={zone.label}
              onChange={(e) => handleChange(index, 'label', e.target.value)}
              className="hr-zone-editor__label-input"
              aria-label={`Zone ${index + 1} label`}
            />
            <div className="hr-zone-editor__range">
              <input
                type="number"
                value={zone.min}
                onChange={(e) => handleChange(index, 'min', e.target.value)}
                className="hr-zone-editor__bpm-input"
                min="60"
                max="220"
                aria-label={`Zone ${index + 1} minimum BPM`}
              />
              <span className="hr-zone-editor__dash">–</span>
              <input
                type="number"
                value={zone.max}
                onChange={(e) => handleChange(index, 'max', e.target.value)}
                className="hr-zone-editor__bpm-input"
                min="60"
                max="220"
                aria-label={`Zone ${index + 1} maximum BPM`}
              />
              <span className="hr-zone-editor__unit">bpm</span>
            </div>
          </div>
        ))}
      </div>

      <div className="hr-zone-editor__actions">
        <button
          type="button"
          className="hr-zone-editor__btn hr-zone-editor__btn--reset"
          onClick={handleReset}
        >
          Reset to Defaults
        </button>
        <button
          type="button"
          className="hr-zone-editor__btn hr-zone-editor__btn--save"
          onClick={handleSave}
        >
          Save Zones
        </button>
      </div>
    </div>
  );
}
