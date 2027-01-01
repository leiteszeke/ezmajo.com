export const INPUT =
	'agentx-focus h-9 w-full min-w-0 rounded-agentx-control border border-solid border-agentx-field-border bg-agentx-guide-field px-2.5 text-agentx-body font-normal text-agentx-ink';
export const LABEL =
	'flex min-w-0 flex-col gap-1.5 text-agentx-caption font-agentx-button';

export const Field = ({ label, value, onChange, ...props }) => (
	<label className={LABEL}>
		{label}
		<input
			type="text"
			value={value ?? ''}
			onChange={(event) => onChange(event.target.value)}
			className={INPUT}
			{...props}
		/>
	</label>
);
