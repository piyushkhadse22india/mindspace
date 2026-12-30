import { Component, type ReactNode } from 'react';

interface Props {
  children: ReactNode;
  /** Shown instead of what broke. `retry` draws the children again. */
  fallback: (retry: () => void) => ReactNode;
  /** A new value is another screen: what broke on the last one is over. */
  screen?: string;
}

interface State {
  broken: boolean;
  screen: string | undefined;
}

/**
 * Without this, one error while drawing takes the whole page away, Help now with it. React keeps no
 * hook for it, so this is the one class component here. Nothing is reported anywhere: an error could
 * hold the person's words.
 */
export class CrashGuard extends Component<Props, State> {
  override state: State = { broken: false, screen: this.props.screen };

  static getDerivedStateFromError(): Partial<State> {
    return { broken: true };
  }

  static getDerivedStateFromProps(props: Props, state: State): Partial<State> | null {
    return props.screen === state.screen ? null : { broken: false, screen: props.screen };
  }

  private readonly retry = () => {
    this.setState({ broken: false });
  };

  override render(): ReactNode {
    return this.state.broken ? this.props.fallback(this.retry) : this.props.children;
  }
}
