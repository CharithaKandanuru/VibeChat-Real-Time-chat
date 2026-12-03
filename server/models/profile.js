function toPublicProfile(user) {
  if (!user) {
    return null;
  }

  return {
    id: user.id,
    username: user.username,
    displayName: user.display_name,
    profileImage: user.profile_image ?? null,
  };
}

function parsePositiveId(value) {
  const id = Number(value);
  if (!Number.isInteger(id) || id <= 0) {
    return null;
  }
  return id;
}

function orderedContactPair(userIdA, userIdB) {
  const first = Number(userIdA);
  const second = Number(userIdB);

  if (first < second) {
    return { userId: first, contactUserId: second };
  }

  return { userId: second, contactUserId: first };
}

module.exports = {
  toPublicProfile,
  parsePositiveId,
  orderedContactPair,
};
