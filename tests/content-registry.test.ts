import { describe, it, expect, beforeEach } from "vitest"

describe("Content Registry Contract", () => {
  let contentRegistry
  const mockTxSender = "ST1PQHQKV0RJXZFY1DGX8MNSNYVE3VGZJSRTPGZGM"
  const mockUser2 = "ST2CY5V39NHDPWSXMW9QDT3HC3GD6Q6XX4CFRK9AG"
  
  beforeEach(() => {
    // Mock contract state reset
    contentRegistry = {
      nextContentId: 1,
      contentRegistry: new Map(),
      contentByHash: new Map(),
      ownerContentCount: new Map(),
    }
  })
  
  describe("Content Registration", () => {
    it("should register new content successfully", () => {
      const title = "Test Content"
      const description = "Test description"
      const contentHash = new Uint8Array(32).fill(1)
      const contentType = "image/jpeg"
      
      const result = registerContent(title, description, contentHash, contentType)
      
      expect(result.success).toBe(true)
      expect(result.value).toBe(1)
      expect(contentRegistry.nextContentId).toBe(2)
    })
    
    it("should fail with invalid input", () => {
      const result = registerContent("", "description", new Uint8Array(32), "image/jpeg")
      
      expect(result.success).toBe(false)
      expect(result.error).toBe(103) // ERR-INVALID-INPUT
    })
    
    it("should fail with duplicate content hash", () => {
      const contentHash = new Uint8Array(32).fill(1)
      
      registerContent("Content 1", "desc1", contentHash, "image/jpeg")
      const result = registerContent("Content 2", "desc2", contentHash, "image/png")
      
      expect(result.success).toBe(false)
      expect(result.error).toBe(102) // ERR-CONTENT-ALREADY-EXISTS
    })
    
    it("should update owner content count", () => {
      registerContent("Content 1", "desc1", new Uint8Array(32).fill(1), "image/jpeg")
      registerContent("Content 2", "desc2", new Uint8Array(32).fill(2), "image/png")
      
      expect(contentRegistry.ownerContentCount.get(mockTxSender)).toBe(2)
    })
  })
  
  describe("Ownership Transfer", () => {
    beforeEach(() => {
      registerContent("Test Content", "description", new Uint8Array(32).fill(1), "image/jpeg")
    })
    
    it("should transfer ownership successfully", () => {
      const result = transferOwnership(1, mockUser2)
      
      expect(result.success).toBe(true)
      const content = contentRegistry.contentRegistry.get(1)
      expect(content.owner).toBe(mockUser2)
    })
    
    it("should fail if not owner", () => {
      // Simulate different tx-sender
      const result = transferOwnership(1, mockUser2, mockUser2)
      
      expect(result.success).toBe(false)
      expect(result.error).toBe(100) // ERR-NOT-AUTHORIZED
    })
    
    it("should fail if transferring to same owner", () => {
      const result = transferOwnership(1, mockTxSender)
      
      expect(result.success).toBe(false)
      expect(result.error).toBe(103) // ERR-INVALID-INPUT
    })
    
    it("should update owner content counts", () => {
      transferOwnership(1, mockUser2)
      
      expect(contentRegistry.ownerContentCount.get(mockTxSender)).toBe(0)
      expect(contentRegistry.ownerContentCount.get(mockUser2)).toBe(1)
    })
  })
  
  describe("Content Metadata Updates", () => {
    beforeEach(() => {
      registerContent("Original Title", "original description", new Uint8Array(32).fill(1), "image/jpeg")
    })
    
    it("should update metadata successfully", () => {
      const result = updateContentMetadata(1, "New Title", "New description")
      
      expect(result.success).toBe(true)
      const content = contentRegistry.contentRegistry.get(1)
      expect(content.title).toBe("New Title")
      expect(content.description).toBe("New description")
    })
    
    it("should fail if not owner", () => {
      const result = updateContentMetadata(1, "New Title", "New description", mockUser2)
      
      expect(result.success).toBe(false)
      expect(result.error).toBe(100) // ERR-NOT-AUTHORIZED
    })
    
    it("should fail with empty title", () => {
      const result = updateContentMetadata(1, "", "New description")
      
      expect(result.success).toBe(false)
      expect(result.error).toBe(103) // ERR-INVALID-INPUT
    })
  })
  
  describe("Content Deactivation", () => {
    beforeEach(() => {
      registerContent("Test Content", "description", new Uint8Array(32).fill(1), "image/jpeg")
    })
    
    it("should deactivate content successfully", () => {
      const result = deactivateContent(1)
      
      expect(result.success).toBe(true)
      const content = contentRegistry.contentRegistry.get(1)
      expect(content.isActive).toBe(false)
    })
    
    it("should fail if not owner", () => {
      const result = deactivateContent(1, mockUser2)
      
      expect(result.success).toBe(false)
      expect(result.error).toBe(100) // ERR-NOT-AUTHORIZED
    })
  })
  
  describe("Read-only Functions", () => {
    beforeEach(() => {
      registerContent("Test Content", "description", new Uint8Array(32).fill(1), "image/jpeg")
    })
    
    it("should get content by ID", () => {
      const content = getContent(1)
      
      expect(content).toBeDefined()
      expect(content.title).toBe("Test Content")
      expect(content.owner).toBe(mockTxSender)
    })
    
    it("should get content by hash", () => {
      const contentHash = new Uint8Array(32).fill(1)
      const content = getContentByHash(contentHash)
      
      expect(content).toBeDefined()
      expect(content.title).toBe("Test Content")
    })
    
    it("should verify ownership correctly", () => {
      expect(verifyOwnership(1, mockTxSender)).toBe(true)
      expect(verifyOwnership(1, mockUser2)).toBe(false)
    })
    
    it("should check content activity status", () => {
      expect(isContentActive(1)).toBe(true)
      
      deactivateContent(1)
      expect(isContentActive(1)).toBe(false)
    })
    
    it("should validate content hash uniqueness", () => {
      const usedHash = new Uint8Array(32).fill(1)
      const newHash = new Uint8Array(32).fill(2)
      
      expect(isContentHashUnique(usedHash)).toBe(false)
      expect(isContentHashUnique(newHash)).toBe(true)
    })
  })
  
  // Mock implementation functions
  function registerContent(title, description, contentHash, contentType, sender = mockTxSender) {
    if (!title || title.length === 0) return { success: false, error: 103 }
    if (contentRegistry.contentByHash.has(contentHash.toString())) return { success: false, error: 102 }
    
    const contentId = contentRegistry.nextContentId
    const content = {
      owner: sender,
      title,
      description,
      contentHash,
      contentType,
      createdAt: Date.now(),
      updatedAt: Date.now(),
      isActive: true,
    }
    
    contentRegistry.contentRegistry.set(contentId, content)
    contentRegistry.contentByHash.set(contentHash.toString(), contentId)
    
    const currentCount = contentRegistry.ownerContentCount.get(sender) || 0
    contentRegistry.ownerContentCount.set(sender, currentCount + 1)
    
    contentRegistry.nextContentId++
    return { success: true, value: contentId }
  }
  
  function transferOwnership(contentId, newOwner, sender = mockTxSender) {
    const content = contentRegistry.contentRegistry.get(contentId)
    if (!content) return { success: false, error: 101 }
    if (content.owner !== sender) return { success: false, error: 100 }
    if (content.owner === newOwner) return { success: false, error: 103 }
    
    const oldOwnerCount = contentRegistry.ownerContentCount.get(content.owner) || 0
    const newOwnerCount = contentRegistry.ownerContentCount.get(newOwner) || 0
    
    contentRegistry.ownerContentCount.set(content.owner, oldOwnerCount - 1)
    contentRegistry.ownerContentCount.set(newOwner, newOwnerCount + 1)
    
    content.owner = newOwner
    content.updatedAt = Date.now()
    
    return { success: true }
  }
  
  function updateContentMetadata(contentId, title, description, sender = mockTxSender) {
    const content = contentRegistry.contentRegistry.get(contentId)
    if (!content) return { success: false, error: 101 }
    if (content.owner !== sender) return { success: false, error: 100 }
    if (!title || title.length === 0) return { success: false, error: 103 }
    
    content.title = title
    content.description = description
    content.updatedAt = Date.now()
    
    return { success: true }
  }
  
  function deactivateContent(contentId, sender = mockTxSender) {
    const content = contentRegistry.contentRegistry.get(contentId)
    if (!content) return { success: false, error: 101 }
    if (content.owner !== sender) return { success: false, error: 100 }
    
    content.isActive = false
    content.updatedAt = Date.now()
    
    return { success: true }
  }
  
  function getContent(contentId) {
    return contentRegistry.contentRegistry.get(contentId)
  }
  
  function getContentByHash(contentHash) {
    const contentId = contentRegistry.contentByHash.get(contentHash.toString())
    return contentId ? contentRegistry.contentRegistry.get(contentId) : null
  }
  
  function verifyOwnership(contentId, user) {
    const content = contentRegistry.contentRegistry.get(contentId)
    return content ? content.owner === user : false
  }
  
  function isContentActive(contentId) {
    const content = contentRegistry.contentRegistry.get(contentId)
    return content ? content.isActive : false
  }
  
  function isContentHashUnique(contentHash) {
    return !contentRegistry.contentByHash.has(contentHash.toString())
  }
})
