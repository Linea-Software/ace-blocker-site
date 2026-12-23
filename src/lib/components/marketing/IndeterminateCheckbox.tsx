import { createEffect } from 'solid-js';

type Props = {
	type?: 'checkbox';
	checked: boolean;
	indeterminate: boolean;
	'aria-label': string;
	onChange: () => void;
};

/** Native checkbox tri-state; its effect belongs to this component, not a ref callback. */
export default function IndeterminateCheckbox(props: Props) {
	let input!: HTMLInputElement;

	createEffect(
		() => props.indeterminate,
		(mixed) => {
			input.indeterminate = Boolean(mixed);
		}
	);

	return (
		<input
			type="checkbox"
			checked={props.checked}
			aria-label={props['aria-label']}
			onChange={props.onChange}
			ref={input}
		/>
	);
}
