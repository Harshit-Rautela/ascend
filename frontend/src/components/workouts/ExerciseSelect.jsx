import {
  useEffect,
  useId,
  useMemo,
  useRef,
  useState,
} from "react";

import {
  Dumbbell,
  ChevronDown,
  Search,
  Check,
  X,
  SearchX,
} from "lucide-react";

function formatLabel(value) {
  if (!value) return "";

  return value
    .toLowerCase()
    .split("_")
    .map(
      (word) =>
        word.charAt(0).toUpperCase() +
        word.slice(1)
    )
    .join(" ");
}

function ExerciseSelect({
  exercises = [],
  value = "",
  onChange,
  disabled = false,
  placeholder = "Choose an exercise",
}) {
  const [isOpen, setIsOpen] = useState(false);
  const [searchTerm, setSearchTerm] = useState("");
  const [activeIndex, setActiveIndex] = useState(-1);

  const containerRef = useRef(null);
  const searchRef = useRef(null);
  const triggerRef = useRef(null);

  const listId = useId();

  const selectedExercise = exercises.find(
    (exercise) => exercise.id === value
  );

  // Filter using name, muscle and equipment.

  const filteredExercises = useMemo(() => {
    const query = searchTerm.trim().toLowerCase();

    if (!query) return exercises;

    return exercises.filter((exercise) =>
      [
        exercise.name,
        exercise.primaryMuscle,
        exercise.equipment,
        ...(exercise.secondaryMuscles ?? []),
      ].some((field) =>
        String(field ?? "")
          .replaceAll("_", " ")
          .toLowerCase()
          .includes(query)
      )
    );
  }, [exercises, searchTerm]);

  // Close dropdown when clicking outside.

  useEffect(() => {
    if (!isOpen) return;

    function handleOutsideClick(event) {
      if (
        containerRef.current &&
        !containerRef.current.contains(event.target)
      ) {
        setIsOpen(false);
        setSearchTerm("");
        setActiveIndex(-1);
      }
    }

    document.addEventListener(
      "pointerdown",
      handleOutsideClick
    );

    return () => {
      document.removeEventListener(
        "pointerdown",
        handleOutsideClick
      );
    };
  }, [isOpen]);

  // Focus search field when dropdown opens.

  useEffect(() => {
    if (isOpen) {
      searchRef.current?.focus();
    }
  }, [isOpen]);

  useEffect(() => {
    if (disabled) {
      setIsOpen(false);
      setSearchTerm("");
      setActiveIndex(-1);
    }
  }, [disabled]);

  // Keep the keyboard-highlighted option visible.

  useEffect(() => {
    if (!isOpen || activeIndex < 0) return;

    const option = document.getElementById(
      `${listId}-option-${activeIndex}`
    );

    option?.scrollIntoView({
      block: "nearest",
    });
  }, [isOpen, activeIndex, listId]);

  function closeDropdown(restoreFocus = false) {
    setIsOpen(false);
    setSearchTerm("");
    setActiveIndex(-1);

    if (restoreFocus) {
      triggerRef.current?.focus();
    }
  }

  function openDropdown() {
    if (disabled) return;

    setSearchTerm("");
    setActiveIndex(-1);
    setIsOpen(true);
  }

  function selectExercise(exercise) {
    onChange?.(exercise.id);

    closeDropdown(true);
  }

  function handleSearchChange(event) {
    setSearchTerm(event.target.value);
    setActiveIndex(-1);
  }

  // Keyboard navigation.

  function handleKeyDown(event) {
    if (event.key === "Escape") {
      event.preventDefault();
      closeDropdown(true);
      return;
    }

    if (event.key === "Tab") {
      closeDropdown();
      return;
    }

    if (event.key === "ArrowDown") {
      event.preventDefault();

      if (filteredExercises.length === 0) return;

      setActiveIndex((current) =>
        Math.min(
          current + 1,
          filteredExercises.length - 1
        )
      );

      return;
    }

    if (event.key === "ArrowUp") {
      event.preventDefault();

      if (filteredExercises.length === 0) return;

      setActiveIndex((current) =>
        Math.max(0, current - 1)
      );

      return;
    }

    if (
      event.key === "Enter" &&
      filteredExercises[activeIndex]
    ) {
      event.preventDefault();

      selectExercise(
        filteredExercises[activeIndex]
      );
    }
  }

  return (
    <div
      className="exercise-select"
      ref={containerRef}
      onBlur={(event) => {
        if (
          !event.currentTarget.contains(
            event.relatedTarget
          )
        ) {
          closeDropdown();
        }
      }}
    >
      {/* Dropdown trigger */}

      <button
        ref={triggerRef}
        type="button"
        className={`exercise-select-trigger ${
          isOpen ? "is-open" : ""
        }`}
        disabled={disabled}
        aria-expanded={isOpen}
        aria-haspopup="listbox"
        aria-controls={isOpen ? listId : undefined}
        aria-label="Select exercise"
        onClick={() =>
          isOpen
            ? closeDropdown()
            : openDropdown()
        }
        onKeyDown={(event) => {
          if (
            event.key === "ArrowDown" &&
            !isOpen
          ) {
            event.preventDefault();
            openDropdown();
          }
        }}
      >
        <Dumbbell
          size={19}
          className="exercise-select-trigger-icon"
        />

        <span
          className={`exercise-select-value ${
            !selectedExercise
              ? "is-placeholder"
              : ""
          }`}
        >
          {selectedExercise?.name ?? placeholder}
        </span>

        <ChevronDown
          size={18}
          className={`exercise-select-chevron ${
            isOpen ? "is-open" : ""
          }`}
        />
      </button>

      {/* Dropdown panel */}

      {isOpen && !disabled && (
        <div className="exercise-select-dropdown">

          {/* Search field */}

          <div className="exercise-select-search">
            <Search size={17} />

            <input
              ref={searchRef}
              type="text"
              role="combobox"
              value={searchTerm}
              placeholder="Search exercises..."
              autoComplete="off"
              aria-label="Search exercises"
              aria-autocomplete="list"
              aria-expanded={true}
              aria-controls={listId}
              aria-activedescendant={
                activeIndex >= 0 &&
                filteredExercises[activeIndex]
                  ? `${listId}-option-${activeIndex}`
                  : undefined
              }
              onChange={handleSearchChange}
              onKeyDown={handleKeyDown}
            />

            {searchTerm && (
              <button
                type="button"
                tabIndex={-1}
                className="exercise-select-clear"
                aria-label="Clear search"
                onMouseDown={(event) =>
                  event.preventDefault()
                }
                onClick={() => {
                  setSearchTerm("");
                  setActiveIndex(-1);
                  searchRef.current?.focus();
                }}
              >
                <X size={15} />
              </button>
            )}
          </div>

          {/* Search result count */}

          <div
            className="exercise-select-count"
            aria-live="polite"
          >
            {filteredExercises.length}{" "}
            {filteredExercises.length === 1
              ? "exercise"
              : "exercises"}{" "}
            available
          </div>

          {/* Exercise options */}

          <div
            className="exercise-select-options"
            role="listbox"
            id={listId}
            aria-label="Available exercises"
          >
            {filteredExercises.map(
              (exercise, index) => {
                const isSelected =
                  exercise.id === value;

                const isActive =
                  index === activeIndex;

                const details = [
                  formatLabel(
                    exercise.primaryMuscle
                  ),
                  exercise.equipment,
                ]
                  .filter(Boolean)
                  .join(" · ");

                return (
                  <div
                    key={exercise.id}
                    id={`${listId}-option-${index}`}
                    role="option"
                    aria-selected={isSelected}
                    className={`exercise-select-option ${
                      isSelected ? "selected" : ""
                    } ${
                      isActive ? "highlighted" : ""
                    }`}
                    onMouseEnter={() =>
                      setActiveIndex(index)
                    }
                    onMouseDown={(event) =>
                      event.preventDefault()
                    }
                    onClick={() =>
                      selectExercise(exercise)
                    }
                  >
                    <div className="exercise-select-option-icon">
                      <Dumbbell size={17} />
                    </div>

                    <div className="exercise-select-option-info">
                      <strong>{exercise.name}</strong>

                      {details && (
                        <span>{details}</span>
                      )}
                    </div>

                    {isSelected && (
                      <Check
                        size={17}
                        className="exercise-select-check"
                      />
                    )}
                  </div>
                );
              }
            )}
          </div>

          {/* Empty search state */}

          {filteredExercises.length === 0 && (
            <div className="exercise-select-empty">
              <SearchX size={25} />

              <strong>No exercises found</strong>

              <span>
                Try another exercise or muscle name.
              </span>
            </div>
          )}

        </div>
      )}
    </div>
  );
}

export default ExerciseSelect;