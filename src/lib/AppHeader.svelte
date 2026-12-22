<script lang="ts">
	import { afterNavigate, goto } from '$app/navigation';
	import { resolve } from '$app/paths';
	import { currency } from '$lib/payments.svelte';
	import Sun from '@tabler/icons-svelte/icons/sun';
	import Moon from '@tabler/icons-svelte/icons/moon';
	import UserCircle from '@tabler/icons-svelte/icons/user-circle';
	import ChevronDown from '@tabler/icons-svelte/icons/chevron-down';
	import ArrowRight from '@tabler/icons-svelte/icons/arrow-right';
	import Logout from '@tabler/icons-svelte/icons/logout';
	import NotificationSubscription from '$lib/NotificationSubscription.svelte';
	import { unregisterServiceWorker } from '$lib/notification';
	let {
		user,
		publicObligationsEnabled = false,
		totalPaid = 0,
		totalPending = 0,
		totalOwed = 0,
		showBalances = true,
		admin = false
	}: {
		user: App.Locals['user'];
		publicObligationsEnabled?: boolean;
		totalPaid?: number;
		totalPending?: number;
		totalOwed?: number;
		showBalances?: boolean;
		admin?: boolean;
	} = $props();
	let accountMenuOpen = $state(false);
	let signingOut = $state(false);
	let notificationsSubscribed = $state(false);
	afterNavigate(() => {
		accountMenuOpen = false;
	});
	const userFirstName = $derived(
		(user?.name ?? user?.email ?? 'Account').trim().split(/\s+/)[0] || 'Account'
	);
	const adminDisabled = $derived(!user?.admin);
	async function handleLogout() {
		if (signingOut) return;
		signingOut = true;
		try {
			await unregisterServiceWorker().catch((err) => console.error('Push cleanup failed:', err));
			const response = await fetch(resolve('/api/auth/logout'), { method: 'POST' });
			if (!response.ok) {
				fetch(resolve('/api/auth/verify-user'), { method: 'GET' }).then((res) => {
					if (!res.ok) {
						goto(resolve('/login'));
					}
				});
				throw new Error('Failed to log out');
			}
			accountMenuOpen = false;
			await goto(resolve('/login'));
		} catch (error) {
			console.error('Logout failed:', error);
			accountMenuOpen = false;
			window.location.href = resolve('/login');
		} finally {
			signingOut = false;
		}
	}
	function toggleTheme() {
		theme = theme === 'dark' ? 'light' : 'dark';
		localStorage.setItem('theme', theme);
		document.documentElement.classList.toggle('dark', theme === 'dark');
		document.documentElement.dataset.colorScheme = isDark ? 'dark' : 'light';
	}
	let theme = $state('light');

	$effect(() => {
		if (localStorage.getItem('theme') === 'dark') {
			document.documentElement.classList.add('dark');
			theme = 'dark';
		} else {
			document.documentElement.classList.remove('dark');
			theme = 'light';
		}
	});
</script>

<svelte:window
	onkeydown={(event) => {
		if (event.key === 'Escape') accountMenuOpen = false;
	}}
/>
<header class="app-header border-b border-border bg-card">
	<div
		class="mx-auto flex w-full max-w-7xl flex-col gap-3 px-4 py-3 sm:flex-row sm:items-center sm:justify-between sm:px-6 max-[480px]:gap-1 max-[480px]:px-3 max-[480px]:py-1.5"
	>
		<div
			class="flex min-w-0 items-start justify-between gap-3 sm:items-center sm:justify-start max-[480px]:gap-2"
		>
			<div class="flex min-w-0 flex-1 items-center gap-3 max-[480px]:gap-2.5">
				<div
					class="flex h-15 w-15 shrink-0 items-center justify-center rounded-lg bg-primary text-primary-foreground max-[480px]:h-10 max-[480px]:w-10"
				>
					<svg
						class="size-10 max-[480px]:size-7"
						viewBox="0 0 24 24"
						fill="none"
						stroke="currentColor"
						stroke-width="2"
						stroke-linecap="round"
						stroke-linejoin="round"
						aria-hidden="true"
						><rect x="3" y="4" width="18" height="18" rx="2" /><path
							d="M3 10h18M8 2v4m8-4v4"
						/></svg
					>
				</div>
				<div class="min-w-0">
					<!-- m-0: Bootstrap's reboot adds p/h1 margins on top of Tailwind's reset -->
					<h1
						class="m-0 text-sm font-semibold leading-tight text-card-foreground max-[480px]:truncate max-[480px]:text-[22px]! max-[340px]:text-lg!"
					>
						Weekly Payments{admin ? ': Admin page' : ''}
					</h1>
					<p class="m-0 text-xs text-muted-foreground max-[480px]:truncate max-[480px]:text-[10px]">
						Track and clear your weekly obligations
					</p>
					{#if publicObligationsEnabled}
						<a
							href={resolve('/obligations-owed')}
							class="mt-1 inline-block text-xs font-medium text-primary underline-offset-4 hover:underline"
							>Public payment summary</a
						>
					{/if}
				</div>
			</div>
			<div class="relative sm:hidden">
				<button
					onclick={() => (accountMenuOpen = !accountMenuOpen)}
					class="flex h-10 w-10 items-center justify-center rounded-2xl border border-border bg-card text-muted-foreground shadow-sm transition hover:bg-muted aria-expanded:bg-muted aria-expanded:text-foreground max-[480px]:h-9 max-[480px]:w-9"
					aria-expanded={accountMenuOpen}
					aria-haspopup="menu"
					aria-label="Open account menu"
				>
					<UserCircle class="size-5" />
				</button>
				{#if accountMenuOpen}
					<div
						class="absolute right-0 z-20 mt-2 w-64 rounded-3xl border border-border bg-card p-2 shadow-xl"
					>
						<div class="rounded-2xl bg-muted px-3 py-2 text-center">
							<p class="m-0 truncate text-base font-semibold text-card-foreground">
								{user?.name}
							</p>
							<p class="m-0 truncate text-xs text-muted-foreground">{user?.email}</p>
						</div>
						<button
							onclick={toggleTheme}
							class="mt-2 flex w-full items-center justify-between rounded-2xl px-3 py-2 text-left text-sm font-medium transition hover:bg-muted disabled:cursor-wait disabled:opacity-60"
						>
							<span>Change Theme</span>
							{#if theme === 'dark'}
								<Sun class="size-4" />
							{:else}
								<Moon class="size-4" />
							{/if}
						</button>
						<NotificationSubscription bind:subscribed={notificationsSubscribed} />
						<button
							onclick={() => {
								accountMenuOpen = false;
								void goto(resolve(admin ? '/' : '/admin'));
							}}
							class="mt-2 flex w-full items-center justify-between rounded-2xl px-3 py-2 text-left text-sm font-medium transition hover:bg-muted disabled:cursor-wait disabled:opacity-60"
							style={adminDisabled ? 'display: none;' : ''}
							disabled={adminDisabled}
						>
							<span>{admin ? 'My payments' : 'Administrator Access'}</span>
							<ArrowRight class="size-4" />
						</button>
						<button
							onclick={handleLogout}
							disabled={signingOut}
							class="mt-2 flex w-full items-center justify-between rounded-2xl px-3 py-2 text-left text-sm font-medium text-destructive transition hover:bg-muted disabled:cursor-wait disabled:opacity-60"
						>
							<span>{signingOut ? 'Logging out...' : 'Logout'}</span>
							<Logout class="size-4" />
						</button>
					</div>
				{/if}
			</div>
		</div>
		<div class="hidden items-center gap-6 sm:flex">
			{#if showBalances}
				<div class="text-right">
					{#if totalPaid < totalOwed}
						<p class="text-xl text-muted-foreground">Net Balance</p>
						<p class="text-sm font-bold text-danger">{currency.format(totalPaid - totalOwed)}</p>
					{:else}
						<p class="text-xl text-muted-foreground">Net Balance</p>
						<p class="text-sm font-bold text-success">{currency.format(totalPaid - totalOwed)}</p>
					{/if}
					<p class="text-xs text-muted-foreground">&nbsp;</p>
				</div>
				<div class="text-right">
					<p class="text-xs text-muted-foreground">Paid</p>
					<p class="text-sm font-semibold text-success">{currency.format(totalPaid)}</p>
					<p class="text-xs text-muted-foreground">+ {currency.format(totalPending)}</p>
				</div>
				<div class="text-right">
					<p class="text-xs text-muted-foreground">Owed</p>
					<p class="text-sm font-semibold text-foreground">{currency.format(totalOwed)}</p>
					<p class="text-xs text-muted-foreground">&nbsp;</p>
				</div>
			{/if}
			<div class="relative">
				<button
					onclick={() => (accountMenuOpen = !accountMenuOpen)}
					class="hidden items-center gap-2 rounded-2xl border border-border bg-card px-3 py-2 text-left shadow-sm transition hover:bg-muted aria-expanded:bg-muted aria-expanded:text-foreground sm:flex"
					aria-expanded={accountMenuOpen}
					aria-haspopup="menu"
				>
					<div class="min-w-0 flex-1 text-right leading-none">
						<p class="m-0 max-w-[160px] truncate text-sm font-semibold text-foreground">
							{userFirstName}
						</p>
					</div>
					<ChevronDown
						class="size-4 shrink-0 text-muted-foreground transition-transform {accountMenuOpen
							? 'rotate-180'
							: ''}"
					/>
				</button>
				{#if accountMenuOpen}
					<div
						class="absolute right-0 z-20 mt-2 w-64 rounded-3xl border border-border bg-card p-2 shadow-xl"
					>
						<div class="rounded-2xl bg-muted px-3 py-2 text-center">
							<p class="m-0 truncate text-base font-semibold text-card-foreground">
								{user?.name}
							</p>
							<p class="m-0 truncate text-xs text-muted-foreground">{user?.email}</p>
						</div>
						<button
							onclick={toggleTheme}
							class="mt-2 flex w-full items-center justify-between rounded-2xl px-3 py-2 text-left text-sm font-medium transition hover:bg-muted disabled:cursor-wait disabled:opacity-60"
						>
							<span>Change Theme</span>
							{#if theme === 'dark'}
								<Sun class="size-4" />
							{:else}
								<Moon class="size-4" />
							{/if}
						</button>
						<NotificationSubscription bind:subscribed={notificationsSubscribed} />
						<button
							onclick={() => {
								accountMenuOpen = false;
								void goto(resolve(admin ? '/' : '/admin'));
							}}
							class="mt-2 flex w-full items-center justify-between rounded-2xl px-3 py-2 text-left text-sm font-medium transition hover:bg-muted disabled:cursor-wait disabled:opacity-60"
							style={adminDisabled ? 'display: none;' : ''}
							disabled={adminDisabled}
						>
							<span>{admin ? 'My payments' : 'Administrator Access'}</span>
							<ArrowRight class="size-4" />
						</button>
						<button
							onclick={handleLogout}
							disabled={signingOut}
							class="mt-2 flex w-full items-center justify-between rounded-2xl px-3 py-2 text-left text-sm font-medium text-destructive transition hover:bg-muted disabled:cursor-wait disabled:opacity-60"
						>
							<span>{signingOut ? 'Logging out...' : 'Logout'}</span>
							<Logout class="size-4" />
						</button>
					</div>
				{/if}
			</div>
		</div>
		{#if showBalances}
			<div
				class="mt-2 grid grid-cols-3 gap-2 sm:hidden max-[480px]:mt-1 max-[480px]:gap-1"
				style="margin-bottom: 0 !important;"
			>
				<div
					class="rounded-xl border border-border bg-background px-2 py-2 text-center shadow-sm max-[480px]:rounded-lg max-[480px]:px-1 max-[480px]:py-0.5"
				>
					<p
						class="text-[9px] uppercase tracking-[0.12em] text-muted-foreground max-[480px]:text-[8px]"
						style="margin-bottom: 0 !important;"
					>
						Net
					</p>
					{#if totalPaid < totalOwed}
						<p
							class="text-xs font-bold leading-tight text-danger max-[480px]:text-[11px]"
							style="margin-bottom: 0 !important;"
						>
							{currency.format(totalPaid - totalOwed)}
						</p>
					{:else}
						<p
							class="text-xs font-bold leading-tight text-success max-[480px]:text-[11px]"
							style="margin-bottom: 0 !important;"
						>
							{currency.format(totalPaid - totalOwed)}
						</p>
					{/if}
				</div>
				<div
					class="rounded-xl border border-border bg-background px-2 py-2 text-center shadow-sm max-[480px]:rounded-lg max-[480px]:px-1 max-[480px]:py-0.5"
				>
					<p
						class="text-[9px] uppercase tracking-[0.12em] text-muted-foreground max-[480px]:text-[8px]"
						style="margin-bottom: 0 !important;"
					>
						Paid
					</p>
					<p
						class="text-xs font-semibold leading-tight text-success max-[480px]:text-[11px]"
						style="margin-bottom: 0 !important;"
					>
						{currency.format(totalPaid)}
					</p>
					<p
						class="text-[9px] leading-tight text-muted-foreground max-[480px]:text-[8px]"
						style="margin-bottom: 0 !important;"
					>
						+ {currency.format(totalPending)}
					</p>
				</div>
				<div
					class="rounded-xl border border-border bg-background px-2 py-2 text-center shadow-sm max-[480px]:rounded-lg max-[480px]:px-1 max-[480px]:py-0.5"
				>
					<p
						class="text-[9px] uppercase tracking-[0.12em] text-muted-foreground max-[480px]:text-[8px]"
						style="margin-bottom: 0 !important;"
					>
						Owed
					</p>
					<p
						class="text-xs font-semibold leading-tight text-foreground max-[480px]:text-[11px]"
						style="margin-bottom: 0 !important;"
					>
						{currency.format(totalOwed)}
					</p>
				</div>
			</div>
		{/if}
	</div>
</header>
