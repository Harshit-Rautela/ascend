
import { useEffect, useMemo, useRef, useState } from "react";
import { Check, ChevronDown, Search, X } from "lucide-react";
import "./workouts.css";

function formatMuscle(muscle) {
  return muscle
    .toLowerCase()
    .split("_")
    .map((word) => word.charAt(0).toUpperCase() + word.slice(1))
    .join(" ");
}

export default function MuscleSelect({
  muscles = [],
  options,
  value,
  onChange,
  multiple = false,
  placeholder = "Select an option",
  excludeValues = [],
  searchPlaceholder = "Search options...",
}) {
  const [isOpen, setIsOpen] = useState(false);
  const [search, setSearch] = useState("");
  const containerRef = useRef(null);

  // Supports both the original muscles prop and generic options.
  const normalizedOptions = useMemo(() => {
    if (options) return options;

    return muscles.map((muscle) => ({
      label: formatMuscle(muscle),
      value: muscle,
    }));
  }, [options, muscles]);

  const selectedValues = multiple
    ? Array.isArray(value)
      ? value
      : []
    : value
      ? [value]
      : [];

  const selectedOptions = selectedValues
    .map((selectedValue) =>
      normalizedOptions.find((option) => option.value === selectedValue)
    )
    .filter(Boolean);

  const filteredOptions = useMemo(() => {
    return normalizedOptions.filter((option) => {
      const isExcluded =
        excludeValues.includes(option.value) &&
        !selectedValues.includes(option.value);

      return (
        !isExcluded &&
        option.label.toLowerCase().includes(search.trim().toLowerCase())
      );
    });
  }, [normalizedOptions, search, excludeValues, value]);

  useEffect(() => {
    function handleOutsideClick(event) {
      if (!containerRef.current?.contains(event.target)) {
        setIsOpen(false);
        setSearch("");
      }
    }

    function handleEscape(event) {
      if (event.key === "Escape") {
        setIsOpen(false);
        setSearch("");
      }
    }

    document.addEventListener("mousedown", handleOutsideClick);
    document.addEventListener("keydown", handleEscape);

    return () => {
      document.removeEventListener("mousedown", handleOutsideClick);
      document.removeEventListener("keydown", handleEscape);
    };
  }, []);

  function handleSelect(optionValue) {
    if (!multiple) {
      onChange(optionValue);
      setIsOpen(false);
      setSearch("");
      return;
    }

    const nextValues = selectedValues.includes(optionValue)
      ? selectedValues.filter((item) => item !== optionValue)
      : [...selectedValues, optionValue];

    onChange(nextValues);
  }

  function removeSelected(optionValue, event) {
    event.stopPropagation();
    onChange(selectedValues.filter((item) => item !== optionValue));
  }

  function clearSelection(event) {
    event.stopPropagation();
    onChange(multiple ? [] : "");
  }

  return (
    <div
      className={`muscle-select ${isOpen ? "muscle-select--open" : ""}`}
      ref={containerRef}
    >
      <button
        type="button"
        className="muscle-select-trigger"
        aria-expanded={isOpen}
        aria-haspopup="listbox"
        onClick={() => setIsOpen((previous) => !previous)}
      >
        <span className="muscle-select-value">
          {selectedOptions.length === 0 ? (
            <span className="muscle-select-placeholder">
              {placeholder}
            </span>
          ) : multiple ? (
            <span className="muscle-select-chips">
              {selectedOptions.map((option) => (
                <span className="muscle-select-chip" key={option.value}>
                  {option.label}
                  <span
                    className="muscle-select-chip-remove"
                    role="button"
                    aria-label={`Remove ${option.label}`}
                    onClick={(event) =>
                      removeSelected(option.value, event)
                    }
                  >
                    <X size={12} />
                  </span>
                </span>
              ))}
            </span>
          ) : (
            selectedOptions[0].label
          )}
        </span>

        <span className="muscle-select-actions">
          {selectedValues.length > 0 && (
            <span
              className="muscle-select-clear"
              role="button"
              aria-label="Clear selection"
              onClick={clearSelection}
            >
              <X size={15} />
            </span>
          )}

          <ChevronDown
            size={18}
            className="muscle-select-chevron"
          />
        </span>
      </button>

      {isOpen && (
        <div className="muscle-select-dropdown">
          <div className="muscle-select-search">
            <Search size={16} />

            <input
              type="text"
              value={search}
              onChange={(event) => setSearch(event.target.value)}
              placeholder={searchPlaceholder}
              autoFocus
            />

            {search && (
              <button
                type="button"
                aria-label="Clear search"
                onClick={() => setSearch("")}
              >
                <X size={14} />
              </button>
            )}
          </div>

          {multiple && selectedValues.length > 0 && (
            <div className="muscle-select-dropdown-header">
              <span>{selectedValues.length} selected</span>
              <button type="button" onClick={() => onChange([])}>
                Clear all
              </button>
            </div>
          )}

          <div
            className="muscle-select-options"
            role="listbox"
            aria-multiselectable={multiple}
          >
            {filteredOptions.length === 0 ? (
              <p className="muscle-select-empty">
                No options found.
              </p>
            ) : (
              filteredOptions.map((option) => {
                const selected = selectedValues.includes(option.value);

                return (
                  <button
                    type="button"
                    key={option.value}
                    className={`muscle-select-option ${
                      selected ? "selected" : ""
                    }`}
                    role="option"
                    aria-selected={selected}
                    onClick={() => handleSelect(option.value)}
                  >
                    <span>{option.label}</span>

                    <span
                      className={`muscle-select-indicator ${
                        multiple ? "checkbox" : "radio"
                      } ${selected ? "checked" : ""}`}
                    >
                      {selected && <Check size={13} />}
                    </span>
                  </button>
                );
              })
            )}
          </div>
        </div>
      )}
    </div>
  );
}
