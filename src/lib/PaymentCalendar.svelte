<script lang="ts">
	import { onMount } from 'svelte';
	import { Calendar, type CalendarOptions } from 'fullcalendar';
	import dayGridPlugin from 'fullcalendar/daygrid';
	import interactionPlugin from 'fullcalendar/interaction';
	import themePlugin from 'fullcalendar/themes/classic';
	import 'fullcalendar/skeleton.css';
	import 'fullcalendar/themes/classic/theme.css';
	import 'fullcalendar/themes/classic/palette.css';
	import './fuck.css';
	import { addDays, currency, toISODate, type AllocatedWeek } from './payments.svelte';

	let {
		weeks,
		onselect,
		titleFormat,
		fitContent = false
	}: {
		weeks: AllocatedWeek[];
		onselect?: (w: AllocatedWeek) => void;
		titleFormat?: (w: AllocatedWeek) => string;
		fitContent?: boolean;
	} = $props();

	let el: HTMLDivElement;
	let calendar = $state.raw<Calendar>();

	// Higher priority wins when ranges overlap.
	const STATUS = {
		exempt: { priority: -1, className: 'week-exempt', color: 'var(--color-muted)' },
		paid: { priority: 0, className: 'week-paid', color: 'var(--color-success)' },
		waiting_approval: { priority: 1, className: 'week-waiting-approval', color: 'var(--color-info)' },
		partial: { priority: 2, className: 'week-partial', color: 'var(--color-warning)' },
		unpaid: { priority: 3, className: 'week-unpaid', color: 'var(--color-danger)' }
	} satisfies Record<AllocatedWeek['status'], object>;

	const CLASSES = {
		className: 'cal-root',
		toolbarClass: 'cal-toolbar',
		toolbarSectionClass: 'cal-section',
		toolbarTitleClass: 'cal-title',
		buttonClass: 'cal-button',
		dayHeaderInnerClass: 'cal-day-header',
		dayCellTopInnerClass: 'cal-day-number',
		eventClass: 'cal-event',
		eventInnerClass: 'cal-event-inner',
		eventTitleClass: 'cal-event-title'
	};

	function defaultTitle(w: AllocatedWeek) {
		const cost = currency.format(w.cost);
		const allocated = currency.format(w.allocated);
		switch (w.status) {
			case 'exempt':
				return 'Exempt · no payment due';
			case 'paid':
				return `Paid · ${cost}`;
			case 'partial':
				return `Partial · ${allocated} / ${cost}`;
			case 'waiting_approval': {
				const pending = currency.format(w.pendingAllocated);
				return `Waiting approval (${pending}) · ${allocated} + ${pending} / ${cost}`;
			}
			default:
				return `Unpaid · ${cost}`;
		}
	}

	const buildEvents = (list: AllocatedWeek[]) =>
		list.map((w) => ({
			id: w.id,
			start: w.dayStart,
			// FullCalendar uses an exclusive end for all-day events.
			end: addDays(w.dayEnd, 1),
			allDay: true,
			title: titleFormat?.(w) ?? defaultTitle(w),
			color: STATUS[w.status].color,
			contrastColor: w.status === 'exempt' ? 'var(--color-foreground)' : '#fff',
			extendedProps: { week: w }
		}));

	const cellClass =
		(list: AllocatedWeek[]): CalendarOptions['dayCellClass'] =>
		({ date, isToday }) => {
			const iso = toISODate(date);
			const [top] = list
				.filter((w) => w.dayStart <= iso && iso <= w.dayEnd)
				.sort((a, b) => STATUS[b.status].priority - STATUS[a.status].priority);
			return ['cal-day', isToday && 'cal-today', top && STATUS[top.status].className]
				.filter(Boolean)
				.join(' ');
		};

	let renderedWeeks: AllocatedWeek[] | undefined;

	onMount(() => {
		calendar = new Calendar(el, {
			...CLASSES,
			plugins: [themePlugin, dayGridPlugin, interactionPlugin],
			initialView: 'dayGridMonth',
			height: fitContent ? 'auto' : '100%',
			expandRows: !fitContent,
			firstDay: 0,
			headerToolbar: { left: 'prev,next today', center: 'title', right: '' },
			events: buildEvents(weeks),
			dayCellClass: cellClass(weeks),
			eventDidMount: ({ el, event }) => {
				el.title = event.title;
			},
			eventClick: (info) => onselect?.(info.event.extendedProps.week as AllocatedWeek)
		});
		calendar.render();
		renderedWeeks = weeks;

		return () => calendar?.destroy();
	});

	// Re-render when weeks change.
	$effect(() => {
		const list = weeks;
		if (!calendar || list === renderedWeeks) return;
		renderedWeeks = list;
		calendar.batchRendering(() => {
			calendar!.removeAllEventSources();
			calendar!.addEventSource(buildEvents(list));
			calendar!.setOption('dayCellClass', cellClass(list));
		});
	});
</script>

<div
	bind:this={el}
	class="w-full min-w-0"
	class:h-full={!fitContent}
	class:fit-content={fitContent}
></div>
