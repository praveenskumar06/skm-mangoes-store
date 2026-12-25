import { Link } from 'react-router-dom';

export default function NotFound() {
  return (
    <div className="min-h-[60vh] flex items-center justify-center px-4 py-16">
      <div className="text-center max-w-md">
        <div className="text-6xl mb-4">🥭</div>
        <h1 className="text-5xl font-extrabold text-green-800 mb-2">404</h1>
        <h2 className="text-xl font-semibold text-gray-800 mb-2">Page Not Found</h2>
        <p className="text-gray-600 text-sm mb-6">
          Sorry, we couldn&apos;t find the page you&apos;re looking for. It may have been moved or doesn&apos;t exist.
        </p>
        <div className="flex flex-wrap justify-center gap-3">
          <Link
            to="/"
            className="px-5 py-2.5 bg-green-700 text-white rounded-lg font-semibold text-sm hover:bg-green-800 transition"
          >
            Back to Home
          </Link>
          <Link
            to="/products"
            className="px-5 py-2.5 bg-yellow-500 text-green-900 rounded-lg font-semibold text-sm hover:bg-yellow-400 transition"
          >
            Browse Mangoes
          </Link>
        </div>
      </div>
    </div>
  );
}
