;; Content Registry Contract
;; Handles registration and ownership verification of digital content

;; Constants
(define-constant CONTRACT-OWNER tx-sender)
(define-constant ERR-NOT-AUTHORIZED (err u100))
(define-constant ERR-CONTENT-NOT-FOUND (err u101))
(define-constant ERR-CONTENT-ALREADY-EXISTS (err u102))
(define-constant ERR-INVALID-INPUT (err u103))
(define-constant ERR-TRANSFER-FAILED (err u104))

;; Data Variables
(define-data-var next-content-id uint u1)

;; Data Maps
(define-map content-registry
  { content-id: uint }
  {
    owner: principal,
    title: (string-ascii 256),
    description: (string-ascii 1024),
    content-hash: (buff 32),
    content-type: (string-ascii 64),
    created-at: uint,
    updated-at: uint,
    is-active: bool
  }
)

(define-map content-by-hash
  { content-hash: (buff 32) }
  { content-id: uint }
)

(define-map owner-content-count
  { owner: principal }
  { count: uint }
)

;; Public Functions

;; Register new content
(define-public (register-content
  (title (string-ascii 256))
  (description (string-ascii 1024))
  (content-hash (buff 32))
  (content-type (string-ascii 64)))
  (let
    (
      (content-id (var-get next-content-id))
      (current-block-height block-height)
    )
    ;; Validate inputs
    (asserts! (> (len title) u0) ERR-INVALID-INPUT)
    (asserts! (> (len content-hash) u0) ERR-INVALID-INPUT)
    (asserts! (is-none (map-get? content-by-hash { content-hash: content-hash })) ERR-CONTENT-ALREADY-EXISTS)

    ;; Store content data
    (map-set content-registry
      { content-id: content-id }
      {
        owner: tx-sender,
        title: title,
        description: description,
        content-hash: content-hash,
        content-type: content-type,
        created-at: current-block-height,
        updated-at: current-block-height,
        is-active: true
      }
    )

    ;; Map content hash to ID for quick lookups
    (map-set content-by-hash
      { content-hash: content-hash }
      { content-id: content-id }
    )

    ;; Update owner content count
    (let
      (
        (current-count (default-to u0 (get count (map-get? owner-content-count { owner: tx-sender }))))
      )
      (map-set owner-content-count
        { owner: tx-sender }
        { count: (+ current-count u1) }
      )
    )

    ;; Increment next content ID
    (var-set next-content-id (+ content-id u1))

    ;; Return success with content ID
    (ok content-id)
  )
)

;; Transfer content ownership
(define-public (transfer-ownership (content-id uint) (new-owner principal))
  (let
    (
      (content-data (unwrap! (map-get? content-registry { content-id: content-id }) ERR-CONTENT-NOT-FOUND))
      (current-owner (get owner content-data))
    )
    ;; Verify caller is current owner
    (asserts! (is-eq tx-sender current-owner) ERR-NOT-AUTHORIZED)
    (asserts! (not (is-eq current-owner new-owner)) ERR-INVALID-INPUT)

    ;; Update content ownership
    (map-set content-registry
      { content-id: content-id }
      (merge content-data {
        owner: new-owner,
        updated-at: block-height
      })
    )

    ;; Update owner content counts
    (let
      (
        (old-owner-count (default-to u0 (get count (map-get? owner-content-count { owner: current-owner }))))
        (new-owner-count (default-to u0 (get count (map-get? owner-content-count { owner: new-owner }))))
      )
      (map-set owner-content-count
        { owner: current-owner }
        { count: (- old-owner-count u1) }
      )
      (map-set owner-content-count
        { owner: new-owner }
        { count: (+ new-owner-count u1) }
      )
    )

    (ok true)
  )
)

;; Update content metadata
(define-public (update-content-metadata
  (content-id uint)
  (title (string-ascii 256))
  (description (string-ascii 1024)))
  (let
    (
      (content-data (unwrap! (map-get? content-registry { content-id: content-id }) ERR-CONTENT-NOT-FOUND))
    )
    ;; Verify caller is owner
    (asserts! (is-eq tx-sender (get owner content-data)) ERR-NOT-AUTHORIZED)
    (asserts! (> (len title) u0) ERR-INVALID-INPUT)

    ;; Update metadata
    (map-set content-registry
      { content-id: content-id }
      (merge content-data {
        title: title,
        description: description,
        updated-at: block-height
      })
    )

    (ok true)
  )
)

;; Deactivate content
(define-public (deactivate-content (content-id uint))
  (let
    (
      (content-data (unwrap! (map-get? content-registry { content-id: content-id }) ERR-CONTENT-NOT-FOUND))
    )
    ;; Verify caller is owner
    (asserts! (is-eq tx-sender (get owner content-data)) ERR-NOT-AUTHORIZED)

    ;; Deactivate content
    (map-set content-registry
      { content-id: content-id }
      (merge content-data {
        is-active: false,
        updated-at: block-height
      })
    )

    (ok true)
  )
)

;; Read-only Functions

;; Get content by ID
(define-read-only (get-content (content-id uint))
  (map-get? content-registry { content-id: content-id })
)

;; Get content by hash
(define-read-only (get-content-by-hash (content-hash (buff 32)))
  (match (map-get? content-by-hash { content-hash: content-hash })
    content-ref (map-get? content-registry { content-id: (get content-id content-ref) })
    none
  )
)

;; Verify content ownership
(define-read-only (verify-ownership (content-id uint) (claimed-owner principal))
  (match (map-get? content-registry { content-id: content-id })
    content-data (is-eq (get owner content-data) claimed-owner)
    false
  )
)

;; Get owner content count
(define-read-only (get-owner-content-count (owner principal))
  (default-to u0 (get count (map-get? owner-content-count { owner: owner })))
)

;; Check if content exists and is active
(define-read-only (is-content-active (content-id uint))
  (match (map-get? content-registry { content-id: content-id })
    content-data (get is-active content-data)
    false
  )
)

;; Get next available content ID
(define-read-only (get-next-content-id)
  (var-get next-content-id)
)

;; Validate content hash uniqueness
(define-read-only (is-content-hash-unique (content-hash (buff 32)))
  (is-none (map-get? content-by-hash { content-hash: content-hash }))
)
