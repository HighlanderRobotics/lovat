import { Component, type ReactNode } from 'react';
import { View } from 'react-native';
import { Button, Message, styles } from './ui';

// Release builds have no red error screen. Contain a render error to its route rather
// than letting a failed or hidden screen take down all Dashboard navigation.
export class ScreenRecovery extends Component<{ children: ReactNode; label: string; onFailure?: () => void; onFailureLayout?: () => void }, { failed: boolean }> {
  state = { failed: false };

  static getDerivedStateFromError() { return { failed: true }; }

  componentDidCatch() { this.props.onFailure?.(); }

  render() {
    if (!this.state.failed) return this.props.children;
    return <View onLayout={this.props.onFailureLayout} style={[styles.fill, { padding: 20, justifyContent: 'center' }]}>
      <Message error={`Couldn’t open ${this.props.label}.`} />
      <Button label="Try again" onPress={() => this.setState({ failed: false })} />
    </View>;
  }
}
