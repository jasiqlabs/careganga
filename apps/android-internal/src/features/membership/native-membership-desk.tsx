import React from "react";
import { StyleSheet, View } from "react-native";
import { careGangaTheme as theme } from "../../../../../packages/design-tokens/src/index";
import { NativeMemberRoster } from "./native-member-roster";
import { NativeMemberReview } from "./native-member-review";
import { NativeMemberDocuments } from "./native-member-documents";

export function NativeMembershipDesk({
  token,
  canViewMembers,
  canExportMembers,
  canReview,
  canConfigure,
  canIssueDocs,
  onExpired
}: {
  token: string;
  canViewMembers: boolean;
  canExportMembers: boolean;
  canReview: boolean;
  canConfigure: boolean;
  canIssueDocs: boolean;
  onExpired: () => void;
}) {
  return (
    <View style={styles.container}>
      {canViewMembers ? (
        <NativeMemberRoster
          token={token}
          canExport={canExportMembers}
          canIssueDocs={canIssueDocs}
          canReview={canReview}
          canConfigure={canConfigure}
          onExpired={onExpired}
        />
      ) : canIssueDocs ? (
        <NativeMemberDocuments token={token} onExpired={onExpired} />
      ) : canReview ? (
        <NativeMemberReview token={token} canConfigure={canConfigure} onExpired={onExpired} />
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: theme.adminCanvas
  }
});
