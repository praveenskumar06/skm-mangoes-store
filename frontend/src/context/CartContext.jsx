import { createContext, useContext, useState, useEffect } from 'react';

const CartContext = createContext(null);

export function CartProvider({ children }) {
  const [items, setItems] = useState(() => {
    const saved = localStorage.getItem('cart');
    return saved ? JSON.parse(saved) : [];
  });

  useEffect(() => {
    localStorage.setItem('cart', JSON.stringify(items));
  }, [items]);

  // Listen for cart-clear events dispatched by AuthContext on login/logout
  useEffect(() => {
    const handleClearCart = () => setItems([]);
    window.addEventListener('cart-clear', handleClearCart);
    return () => window.removeEventListener('cart-clear', handleClearCart);
  }, []);

  const addToCart = (product, qty = 1) => {
    setItems((prev) => {
      const maxStock = product.stockKg != null ? Number(product.stockKg) : Infinity;
      const existing = prev.find((i) => i.id === product.id);
      if (existing) {
        const nextQty = Math.min(maxStock, existing.quantity + qty);
        return prev.map((i) =>
          i.id === product.id ? { ...i, ...product, quantity: nextQty } : i
        );
      }
      const initialQty = Math.min(maxStock, qty);
      if (initialQty <= 0) return prev;
      return [...prev, { ...product, quantity: initialQty }];
    });
  };

  const updateQuantity = (productId, quantity) => {
    if (quantity <= 0) {
      removeFromCart(productId);
      return;
    }
    setItems((prev) =>
      prev.map((i) => {
        if (i.id !== productId) return i;
        const maxStock = i.stockKg != null ? Number(i.stockKg) : Infinity;
        return { ...i, quantity: Math.min(maxStock, quantity) };
      })
    );
  };

  const removeFromCart = (productId) => {
    setItems((prev) => prev.filter((i) => i.id !== productId));
  };

  const clearCart = () => setItems([]);

  const totalItems = items.reduce((sum, i) => sum + i.quantity, 0);
  const totalPrice = items.reduce(
    (sum, i) => sum + (i.effectivePrice || i.originalPrice) * i.quantity,
    0
  );

  return (
    <CartContext.Provider
      value={{ items, addToCart, updateQuantity, removeFromCart, clearCart, totalItems, totalPrice }}
    >
      {children}
    </CartContext.Provider>
  );
}

// eslint-disable-next-line react-refresh/only-export-components
export const useCart = () => useContext(CartContext);
