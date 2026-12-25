import { Component } from 'react';
import { Link } from 'react-router-dom';

export default class ErrorBoundary extends Component {
  constructor(props) {
    super(props);
    this.state = { hasError: false };
  }

  static getDerivedStateFromError() {
    return { hasError: true };
  }

  componentDidCatch(error, errorInfo) {
    console.error('ErrorBoundary caught an error:', error, errorInfo);
  }

  handleReset = () => {
    this.setState({ hasError: false });
  };

  render() {
    if (this.state.hasError) {
      return (
        <div className="min-h-screen flex items-center justify-center bg-gray-50 px-4">
          <div className="bg-white rounded-2xl shadow-lg p-8 max-w-md w-full text-center">
            <div className="text-5xl mb-4">🥭</div>
            <h1 className="text-2xl font-bold text-green-800 mb-2">Something went wrong</h1>
            <p className="text-gray-600 text-sm mb-6">
              We ran into an unexpected issue. Please try reloading the page or returning home.
            </p>
            <div className="flex flex-wrap justify-center gap-3">
              <button
                type="button"
                onClick={() => window.location.reload()}
                className="px-5 py-2.5 bg-green-700 text-white rounded-lg font-semibold text-sm hover:bg-green-800 transition"
              >
                Reload Page
              </button>
              <Link
                to="/"
                onClick={this.handleReset}
                className="px-5 py-2.5 bg-yellow-500 text-green-900 rounded-lg font-semibold text-sm hover:bg-yellow-400 transition"
              >
                Go Home
              </Link>
            </div>
          </div>
        </div>
      );
    }

    return this.props.children;
  }
}
