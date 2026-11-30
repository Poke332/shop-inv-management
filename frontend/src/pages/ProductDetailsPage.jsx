import { useEffect, useRef, useState } from 'react'

import { Link, useLocation, useNavigate, useParams } from 'react-router'

import { httpApi } from '../data/httpApi.js'
import { useAuth } from '../hooks/useAuth.js'
import { useCart } from '../hooks/useCart.js'
import { discountPercent, formatIdr, fireToast } from '../utils/utils.js'
import { ProductImageGallery } from '../components/product-details/ProductImageGallery.jsx'
import { SpecsTable } from '../components/product-details/SpecsTable.jsx'
import { ReviewList } from '../components/product-details/ReviewList.jsx'
import { StarRating } from '../components/StarRating.jsx'
import { QuantityStepper } from '../components/QuantityStepper.jsx'

/**
 * Product-details page (docs/product-details/IMPLEMENTATION.md). The
 * route is PUBLIC (guests see variant A; staff+ still see
 * variant B — every role read is null-safe via user?.role). A guest's
 * "Add to cart" CTA redirects to /login carrying {from, pendingAdd, buyNow};
 * the product page returns after sign-in and performs the deferred add on
 * mount (success toast; buyNow then continues to /cart). Buyer variant =
 * full purchase affordances; variant B (staff/manager/admin) is read-only —
 * no Add to Cart, no quantity stepper, plus the "Manage stock →" /
 * "Review panel →" links on the stock line. hero-info split (media 440px
 * col, gap 32 -> 24 mobile, stacks <768); SpecsTable (P-231 = the 6-pair
 * spec table); ReviewList = PUBLIC reviews only (hidden never render but
 * count in the "Reviews (128)" total); stock line states (in-stock
 * willowGreen / 1–5 "Only N left" / 0 out-of-stock) per the doc; AddToCart
 * is wired to the cart module via httpApi.addToCart + the cart context's
 * refresh, firing the "Added — View cart" toast.
 *
 * Route /products/:id — PUBLIC; back link is history-aware
 * (falls back to /). Page-local state (selected thumb, quantity) resets on
 * navigation; the quantity chosen here seeds the cart line.
 */
export default function ProductDetailsPage() {
  const { id } = useParams()
  const { user } = useAuth()
  const navigate = useNavigate()
  const location = useLocation()
  const { refresh } = useCart()

  const [product, setProduct] = useState(null)
  const [reviews, setReviews] = useState(null)
  const [error, setError] = useState(null)
  const [retry, setRetry] = useState(0)
  const [qty, setQty] = useState(1)
  const [adding, setAdding] = useState(false)

  const isBuyer = user?.role === 'buyer'
  const isGuest = user === null

  // guest CTA return flow — after sign-in, location.state
  // carries {pendingAdd, buyNow}. The page mounts with the product already
  // known (same id), so fire the deferred add once the product lands; the
  // buyNow variant continues to /cart after the add.
  const pendingHandled = useRef(false)
  
  useEffect(() => {
    let alive = true
    setError(null)
    setProduct(null)
    setReviews(null)
    const savedQty = localStorage.getItem('quantity')
    if (savedQty) {
      const parsedQty = JSON.parse(savedQty)
      if (parsedQty && parsedQty.value) {
        setQty(parsedQty.value)
      } else {
        setQty(1)
      }
    }
    httpApi
      .getProduct(id)
      .then((p) => {
        if (alive) setProduct(p)
      })
      .catch((err) => {
        if (alive) setError(err)
      })
    httpApi
      .getProductReviews(id)
      .then((r) => {
        if (alive) setReviews(r)
      })
      .catch((err) => {
        if (alive) setError(err)
      })
    return () => {
      alive = false
    }
  }, [id, retry])

  // Reset the quantity when the product (or its stock) changes so the
  // stepper never clamps above the live stock.
  useEffect(() => {
    const savedQty = localStorage.getItem('quantity')
    if (savedQty) {
      const parsedQty = JSON.parse(savedQty)
      if (parsedQty && parsedQty.value) {
        setQty(parsedQty.value)
      } else {
        setQty(1)
      }
    }
  }, [product?.id, product?.stock])

  const performAdd = async (p, q, buyNow) => {
    setAdding(true)
    try {
      await httpApi.addToCart({ productId: p.id, qty: q })
      await refresh()
      fireToast({ tone: 'success', text: 'Added — View cart', actionLabel: 'View cart', to: '/cart' })
      if (buyNow) navigate('/cart')
    } catch {
      // on failure clamp qty to the live stock and
      // report the error per the doc.
      setQty(Math.min(q, p.stock))
      fireToast({ tone: 'error', text: "Couldn't add to cart — stock changed. Reload." })
    } finally {
      setAdding(false)
    }
  }

  // Mount-time deferred add (the guest sign-in return) — once, per product.
  useEffect(() => {
    if (pendingHandled.current || !product) return
    const st = location.state
    if (st?.pendingAdd && st.pendingAdd === product.id) {
      pendingHandled.current = true
      performAdd(product, 1, !!st.buyNow)
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [product])

  const addToCart = async () => {
    if (!isBuyer || !product || adding || product.stock === 0) return
    performAdd(product, qty, false)
  }

  const guestCta = () => {
    navigate('/login', {
      state: { from: `/products/${id}`, pendingAdd: id, buyNow: false },
    })
  }

  const back = () => {
    if (window.history.length > 2) navigate(-1)
    else navigate('/')
  }

  if (error && !product) {
    // 404 = the id does not exist (typed/stale/invalid link): show the
    // invalid-link state, not "Try again". Anything else (network, 500…)
    // keeps the retry affordance.
    const notFound = error.status === 404
    return (
      <div className="page pt-section-rhythm">
        {notFound ? (
          <div className="state-error" role="alert">
            <p>
              This product link doesn't exist — the item may have been
              removed, or the link is out of date.
            </p>
            <button type="button" className="btn-primary" onClick={() => navigate('/')}>
              Back to the store
            </button>
          </div>
        ) : (
          <div className="state-error" role="alert">
            Couldn't load this product.{' '}
            <button type="button" className="btn-destructive ml-2" onClick={() => setRetry((n) => n + 1)}>
              Try again
            </button>
          </div>
        )}
      </div>
    )
  }

  if (!product) {
    return (
      <div className="page pt-section-rhythm">
        <div className="grid gap-card-gutter" style={{ gridTemplateColumns: 'repeat(2, minmax(0, 1fr))' }}>
          <div className="skeleton skeleton-tile" style={{ aspectRatio: '4 / 3' }} />
          <div className="flex flex-col gap-3">
            <div className="skeleton skeleton-line-sm" />
            <div className="skeleton skeleton-line" />
            <div className="skeleton h-6 w-40" />
            <div className="skeleton h-11 w-40" />
          </div>
        </div>
      </div>
    )
  }

  const discount = discountPercent(product)
  const oos = product.stock === 0
  const low = !oos && product.stock <= product.lowStockThreshold

  return (
    <div className="page pt-section-rhythm pb-section-rhythm">
      <button type="button" onClick={back} className="text-meta font-medium text-atomicTangerine-600 hover:underline mb-4">
        ← Back to shop
      </button>

      <div className="flex flex-col gap-6 md:flex-row md:gap-8">
        {/* media column: 440px on desktop, stacks on top <768 */}
        <div className="w-full md:w-[440px] md:flex-none">
          <ProductImageGallery product={product} />
        </div>

        {/* info column */}
        <div className="flex-1 min-w-0">
          <p className="text-meta text-blueSlate-700">{product.brand}</p>
          <h1 className="text-h1 font-h1 text-ink mt-1">{product.name}</h1>

          {reviews ? (
            <div className="flex items-center gap-2 mt-2">
              <StarRating value={reviews.average} />
              <span className="text-meta text-blueSlate-700">
                {reviews.average.toFixed(1)} ({reviews.total} reviews)
              </span>
            </div>
          ) : null}

          <div className="flex items-center gap-2.5 mt-3 flex-wrap">
            <span className="text-[24px] leading-8 font-semibold text-atomicTangerine-600">
              {formatIdr(product.price)}
            </span>
            {product.onSale && product.originalPrice ? (
              <span className="text-body text-blueSlate-600 line-through">{formatIdr(product.originalPrice)}</span>
            ) : null}
            {discount > 0 ? (
              <span className="badge" style={{ background: 'var(--strawberryRed-100)', color: 'var(--strawberryRed-700)' }}>
                −{discount}%
              </span>
            ) : null}
          </div>

          {/* stock line: in-stock willowGreen / 1–5 "Only N left" / 0 out-of-stock */}
          <div className="mt-4 flex items-center gap-4 flex-wrap" aria-live="polite">
            {oos ? (
              <span className="badge badge-out">Out of stock</span>
            ) : low ? (
              <span className="text-body font-medium text-willowGreen-600">
                Only {product.stock} left
              </span>
            ) : (
              <span className="text-body font-medium text-willowGreen-600">
                In stock · {product.stock} left
              </span>
            )}

            {/* variant B extra links (staff/manager/admin ONLY — a guest is
                user === null and must not see them; null-safe user?.role
                reads throughout) */}
            {user && user.role !== 'buyer' ? (
              <>
                <Link to={user.role === 'staff' ? '/ops/orders' : `/ops/products/${id}/edit`} className="text-meta font-medium text-atomicTangerine-600 hover:underline">
                  Manage stock →
                </Link>
                {user.role !== 'staff' ? (
                  <Link to={`/ops/reviews?product=${id}`} className="text-meta font-medium text-atomicTangerine-600 hover:underline">
                    Review panel →
                  </Link>
                ) : null}
              </>
            ) : null}
          </div>

          {/* buyer purchase row: quantity stepper + Add to Cart. Variant B
              (staff+) removes both. A guest gets a single
              "Sign in to buy" CTA that carries the deferred-add payload to
              /login — the guest sees variant A otherwise (no stepper). */}
          {isBuyer ? (
            <div className="flex items-center gap-4 mt-5">
              <QuantityStepper value={qty} min={1} max={Math.max(product.stock, 1)} onChange={setQty} />
              {oos ? (
                <button type="button" disabled className="h-11 px-7 rounded-lg text-body font-medium" style={{ background: 'var(--strawberryRed-100)', color: 'var(--strawberryRed-700)', cursor: 'not-allowed' }}>
                  Out of stock
                </button>
              ) : (
                <button
                  type="button"
                  onClick={addToCart}
                  disabled={adding}
                  aria-busy={adding}
                  className="btn-primary px-7 whitespace-nowrap"
                >
                  {adding ? (
                    <span className="inline-flex items-center gap-2">
                      <span className="spinner" aria-hidden="true" />
                      Adding…
                    </span>
                  ) : (
                    'Add to cart'
                  )}
                </button>
              )}
            </div>
          ) : null}

          {isGuest ? (
            <div className="mt-5">
              {oos ? null : (
                <button
                  type="button"
                  onClick={guestCta}
                  className="btn-primary px-7 whitespace-nowrap w-full sm:w-auto"
                >
                  Sign in to buy
                </button>
              )}
            </div>
          ) : null}

          {/* specs */}
          {product.specs?.length ? (
            <div className="mt-10">
              <h2 className="text-section text-ink tracking-[0.05em] mb-4">Specs</h2>
              <SpecsTable specs={product.specs} />
            </div>
          ) : null}

          {/* description */}
          {product.description ? (
            <div className="mt-10">
              <h2 className="text-section text-ink tracking-[0.05em] mb-4">Description</h2>
              <div className="rounded-[10px] border border-blueSlate-200 bg-canvas p-4">
                <p className="text-body text-blueSlate-700 leading-[22px]">{product.description}</p>
              </div>
            </div>
          ) : null}
        </div>
      </div>

      {/* reviews: public only (hidden count in the total but never render) */}
      {reviews ? (
        <div className="mt-10">
          <h2 className="text-section text-ink tracking-[0.05em] mb-4">Reviews ({reviews.total})</h2>
          <div className="rounded-[10px] border border-blueSlate-200 bg-canvas p-4">
            {reviews.total === 0 ? (
              <p className="text-body text-blueSlate-700">There are no reviews yet for this product</p>
            ) : (
              <ReviewList reviews={reviews} productName={product.name} />
            )}
          </div>
        </div>
      ) : null}
    </div>
  )
}
