/**
 * Generates a deterministic conversation ID for two users.
 * Always returns the same ID regardless of which user is the sender.
 * 
 * @param {number} userIdA - First user ID
 * @param {number} userIdB - Second user ID
 * @returns {string} Conversation ID in format "smallerId_largerId"
 */
function generateConversationId(userIdA, userIdB) {
  const idA = Number(userIdA);
  const idB = Number(userIdB);
  
  if (idA < idB) {
    return `${idA}_${idB}`;
  }
  
  return `${idB}_${idA}`;
}

module.exports = {
  generateConversationId,
};
